//! What a mouse is and has, asked once each time it connects: which
//! allowlisted features it has and where, its name, and the state of each
//! setting Dashi offers. Nothing here writes.

use std::collections::BTreeMap;

use super::caps::{self, Battery, Caps, Control, Hosts};
use super::features::{Call, Feature};
use super::session::{HidppError, Session};

/// HID++ 2.0's device types that are mice (0x0005 function 2): a mouse, a trackball.
const MOUSE_TYPES: [u8; 2] = [3, 5];

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Mouse {
    /// The device index: 1 to 6 behind a receiver, 0xFF on Bluetooth.
    pub(crate) device: u8,
    pub(crate) name: String,
    /// Feature → index on this mouse.
    pub(crate) features: BTreeMap<Feature, u8>,
    pub(crate) caps: Caps,
}

impl Mouse {
    pub(crate) fn index(&self, feature: Feature) -> u8 {
        self.features.get(&feature).copied().unwrap_or(0)
    }

    pub(crate) fn call(
        &self,
        session: &mut Session,
        feature: Feature,
        function: u8,
        params: &[u8],
    ) -> Result<[u8; 16], HidppError> {
        let call = Call::new(feature, function, params).map_err(|_| HidppError::Absent)?;
        session.call(self.device, self.index(feature), &call)
    }
}

/// Ping `device`; true when it answers as HID++ 2.0 or newer.
pub(crate) fn ping(session: &mut Session, device: u8) -> Result<bool, HidppError> {
    let call = Call::new(Feature::Root, 1, &[0, 0, 0x5A]).map_err(|_| HidppError::Absent)?;
    let reply = session.call(device, 0, &call)?;
    Ok(reply[0] >= 2)
}

/// Ask `device` what it is and has; None when it isn't a HID++ 2.0 mouse.
pub(crate) fn probe(session: &mut Session, device: u8) -> Result<Option<Mouse>, HidppError> {
    if !ping(session, device)? {
        return Ok(None);
    }
    let mut features = BTreeMap::new();
    features.insert(Feature::Root, 0);
    for feature in Feature::ALL.into_iter().skip(1) {
        let [hi, lo] = feature.id().to_be_bytes();
        let call = Call::new(Feature::Root, 0, &[hi, lo]).map_err(|_| HidppError::Absent)?;
        let reply = session.call(device, 0, &call)?;
        if reply[0] != 0 {
            features.insert(feature, reply[0]);
        }
    }
    let mut mouse = Mouse {
        device,
        name: String::new(),
        features,
        caps: Caps::default(),
    };
    if !mouse.features.contains_key(&Feature::Name) {
        return Ok(None);
    }
    let kind = mouse.call(session, Feature::Name, 2, &[])?[0];
    if !MOUSE_TYPES.contains(&kind) {
        return Ok(None);
    }
    mouse.name = name(session, &mouse)?;
    mouse.caps = read_caps(session, &mouse);
    Ok(Some(mouse))
}

fn name(session: &mut Session, mouse: &Mouse) -> Result<String, HidppError> {
    let length = usize::from(mouse.call(session, Feature::Name, 0, &[])?[0]).min(64);
    let mut bytes = Vec::new();
    while bytes.len() < length {
        let offset = u8::try_from(bytes.len()).unwrap_or(u8::MAX);
        let chunk = mouse.call(session, Feature::Name, 1, &[offset])?;
        let take = (length - bytes.len()).min(16);
        bytes.extend_from_slice(&chunk[..take]);
    }
    Ok(caps::printable(&bytes))
}

/// Each setting the mouse has, read; a feature that fails to answer is left out.
pub(crate) fn read_caps(session: &mut Session, mouse: &Mouse) -> Caps {
    let has = |feature| mouse.features.contains_key(&feature);
    let mut caps = Caps::default();
    if has(Feature::Dpi) {
        caps.dpi = read_dpi(session, mouse).ok();
    }
    if has(Feature::SmartShift) {
        caps.smart_shift = mouse
            .call(session, Feature::SmartShift, 0, &[])
            .ok()
            .map(|r| caps::SmartShift::from_reply(&r, false));
    } else if has(Feature::SmartShiftEnhanced) {
        caps.smart_shift = mouse
            .call(session, Feature::SmartShiftEnhanced, 1, &[])
            .ok()
            .map(|r| caps::SmartShift::from_reply(&r, true));
    }
    if has(Feature::HiResWheel) {
        caps.wheel = mouse
            .call(session, Feature::HiResWheel, 1, &[])
            .ok()
            .map(|r| caps::Wheel::from_reply(&r));
    }
    if has(Feature::ThumbWheel) {
        caps.thumb_wheel = mouse
            .call(session, Feature::ThumbWheel, 1, &[])
            .ok()
            .map(|r| caps::ThumbWheel::from_reply(&r));
    }
    if has(Feature::Controls) {
        caps.controls = read_controls(session, mouse).unwrap_or_default();
    }
    if has(Feature::ChangeHost) {
        caps.hosts = read_hosts(session, mouse).ok();
    }
    caps.battery = read_battery(session, mouse);
    caps
}

fn read_dpi(session: &mut Session, mouse: &Mouse) -> Result<caps::Dpi, HidppError> {
    let list = mouse.call(session, Feature::Dpi, 1, &[0])?;
    let now = mouse.call(session, Feature::Dpi, 2, &[0])?;
    let choices = caps::dpi_list(&list[1..]);
    if choices.is_empty() {
        return Err(HidppError::Absent);
    }
    Ok(caps::Dpi {
        value: u16::from_be_bytes([now[1], now[2]]),
        choices,
    })
}

fn read_controls(session: &mut Session, mouse: &Mouse) -> Result<Vec<Control>, HidppError> {
    let count = mouse.call(session, Feature::Controls, 0, &[])?[0].min(32);
    let mut controls = Vec::new();
    for i in 0..count {
        let reply = mouse.call(session, Feature::Controls, 1, &[i])?;
        controls.push(Control::from_reply(&reply));
    }
    Ok(controls)
}

fn read_hosts(session: &mut Session, mouse: &Mouse) -> Result<Hosts, HidppError> {
    let reply = mouse.call(session, Feature::ChangeHost, 0, &[])?;
    let count = reply[0].min(8);
    let mut paired = Vec::new();
    if mouse.features.contains_key(&Feature::HostsInfo) {
        for host in 0..count {
            let info = mouse.call(session, Feature::HostsInfo, 1, &[host]);
            // Status 1: a computer is paired in that slot; no answer: unknown.
            paired.push(info.ok().map(|r| r[1] == 1));
        }
    }
    Ok(Hosts {
        count,
        current: reply[1],
        paired,
    })
}

fn read_battery(session: &mut Session, mouse: &Mouse) -> Option<Battery> {
    if mouse.features.contains_key(&Feature::UnifiedBattery) {
        let reply = mouse.call(session, Feature::UnifiedBattery, 1, &[]).ok()?;
        return Some(Battery::unified(&reply));
    }
    if mouse.features.contains_key(&Feature::Battery) {
        let reply = mouse.call(session, Feature::Battery, 0, &[]).ok()?;
        return Some(Battery::legacy(&reply));
    }
    None
}
