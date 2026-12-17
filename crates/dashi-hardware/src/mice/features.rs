//! The allowlist (docs/hardware.md, "Mice"): the HID++ 2.0 features Dashi
//! speaks to a mouse, and of each only the functions named here. A `Call`
//! is the only way to make a request, and it refuses anything else, so a
//! firmware update, a reset, pairing, unpairing, onboard memory or a
//! persistent setting cannot be framed (`wire_tests.rs` holds it).

use super::report::{LONG_LEN, request};

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) enum Feature {
    /// 0x0000: GetFeature (0) and Ping (1).
    Root,
    /// 0x0005: the name's length (0), its characters (1), the device type (2).
    Name,
    /// 0x1000: the level and charging (0).
    Battery,
    /// 0x1004: capabilities (0) and status (1).
    UnifiedBattery,
    /// 0x1814: the host count and current host (0); switch host (1).
    ChangeHost,
    /// 0x1815: feature info (0) and one host's status (1); read only.
    HostsInfo,
    /// 0x1B04: count (0), control info (1), its reporting (2), set its reporting (3).
    Controls,
    /// 0x1D4B: events only (the mouse woke or reconnected).
    WirelessStatus,
    /// 0x2110: get (0) and set (1) the wheel's ratchet and SmartShift.
    SmartShift,
    /// 0x2111: capabilities (0), get (1) and set (2).
    SmartShiftEnhanced,
    /// 0x2121: capabilities (0), get (1) and set (2) the wheel's mode.
    HiResWheel,
    /// 0x2150: info (0), status (1), set reporting (2).
    ThumbWheel,
    /// 0x2201: sensors (0), DPI list (1), DPI (2), set DPI (3).
    Dpi,
}

impl Feature {
    pub(crate) const ALL: [Feature; 13] = [
        Feature::Root,
        Feature::Name,
        Feature::Battery,
        Feature::UnifiedBattery,
        Feature::ChangeHost,
        Feature::HostsInfo,
        Feature::Controls,
        Feature::WirelessStatus,
        Feature::SmartShift,
        Feature::SmartShiftEnhanced,
        Feature::HiResWheel,
        Feature::ThumbWheel,
        Feature::Dpi,
    ];

    pub(crate) fn id(self) -> u16 {
        match self {
            Feature::Root => 0x0000,
            Feature::Name => 0x0005,
            Feature::Battery => 0x1000,
            Feature::UnifiedBattery => 0x1004,
            Feature::ChangeHost => 0x1814,
            Feature::HostsInfo => 0x1815,
            Feature::Controls => 0x1B04,
            Feature::WirelessStatus => 0x1D4B,
            Feature::SmartShift => 0x2110,
            Feature::SmartShiftEnhanced => 0x2111,
            Feature::HiResWheel => 0x2121,
            Feature::ThumbWheel => 0x2150,
            Feature::Dpi => 0x2201,
        }
    }

    pub(crate) fn from_id(id: u16) -> Option<Feature> {
        Feature::ALL.into_iter().find(|feature| feature.id() == id)
    }

    /// The functions Dashi may call.
    fn functions(self) -> &'static [u8] {
        match self {
            Feature::Root | Feature::HostsInfo => &[0, 1],
            Feature::Name | Feature::SmartShiftEnhanced | Feature::HiResWheel => &[0, 1, 2],
            Feature::ThumbWheel => &[0, 1, 2],
            Feature::Battery => &[0],
            Feature::UnifiedBattery | Feature::ChangeHost | Feature::SmartShift => &[0, 1],
            Feature::Controls | Feature::Dpi => &[0, 1, 2, 3],
            Feature::WirelessStatus => &[],
        }
    }
}

/// `setCidReporting`'s flag bits Dashi may send: divert and its valid bit,
/// raw XY and its valid bit. Never persist (bits 2 and 3) or force raw XY (6, 7).
pub(crate) const REPORT_DIVERT: u8 = 0x01;
pub(crate) const REPORT_DIVERT_VALID: u8 = 0x02;
pub(crate) const REPORT_RAW_XY: u8 = 0x10;
pub(crate) const REPORT_RAW_XY_VALID: u8 = 0x20;
const REPORT_ALLOWED: u8 =
    REPORT_DIVERT | REPORT_DIVERT_VALID | REPORT_RAW_XY | REPORT_RAW_XY_VALID;

/// The hi-res wheel mode's bit that sends the wheel to HID++ instead of the
/// mouse's own reports: Dashi never sets it.
pub(crate) const WHEEL_TO_HIDPP: u8 = 0x01;

/// One allowed request, built and checked.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Call {
    pub(crate) feature: Feature,
    pub(crate) function: u8,
    pub(crate) params: Vec<u8>,
}

impl Call {
    /// The call, if the allowlist allows it.
    pub(crate) fn new(feature: Feature, function: u8, params: &[u8]) -> Result<Call, String> {
        if !feature.functions().contains(&function) || params.len() > 16 {
            return Err(format!(
                "function {function} of feature {:04x} is not on the allowlist",
                feature.id()
            ));
        }
        let refuse = |what: &str| Err(format!("{what} is never sent"));
        let at = |i: usize| params.get(i).copied().unwrap_or(0);
        match (feature, function) {
            // GetFeature only names a feature on the list.
            (Feature::Root, 0)
                if Feature::from_id(u16::from_be_bytes([at(0), at(1)])).is_none() =>
            {
                return refuse("asking for a feature off the allowlist");
            }
            // setCidReporting: no persistence, no remapping.
            (Feature::Controls, 3) if at(2) & !REPORT_ALLOWED != 0 || at(3) != 0 || at(4) != 0 => {
                return refuse("a persistent or remapped control");
            }
            (Feature::HiResWheel, 2) if at(0) & WHEEL_TO_HIDPP != 0 => {
                return refuse("the wheel diverted to HID++");
            }
            (Feature::ThumbWheel, 2) if at(0) != 0 => {
                return refuse("the thumb wheel diverted to HID++");
            }
            _ => {}
        }
        Ok(Call {
            feature,
            function,
            params: params.to_vec(),
        })
    }

    /// The bytes for `device`, whose `feature` is at `index`.
    pub(super) fn frame(&self, device: u8, index: u8) -> [u8; LONG_LEN] {
        request(device, index, self.function, &self.params)
    }
}

/// The receiver's pairing-information register (0xB5) for a slot: the only
/// register Dashi reads, and it writes none.
pub(crate) const PAIRING_REGISTER: u8 = 0xB5;

/// The sub-register naming `slot` on a Bolt receiver (0x5N) or a Unifying one (0x2N).
pub(crate) fn pairing_sub(bolt: bool, slot: u8) -> Option<u8> {
    (1..=6)
        .contains(&slot)
        .then(|| if bolt { 0x50 } else { 0x20 } + slot)
}
