//! Some asus-armoury drivers reject CPU limits with EBUSY until asus-wmi
//! has an active fan curve. A thermal profile change clears that flag.
//! The driver can load the current mode's factory points itself.

use std::io;

use super::{Found, Knob, KnobValue, Machine, SetError};
use crate::knobs::Backend;

const LIMITS: [Knob; 3] = [Knob::PptSpl, Knob::PptSppt, Knob::PptFppt];

fn armoury_limit(found: &Found) -> bool {
    LIMITS.contains(&found.knob) && matches!(&found.backend, Backend::Attr(a) if a.is_armoury())
}

impl Machine {
    fn curve_required(&self) -> bool {
        self.model
            .as_ref()
            .is_some_and(|model| model.quirks.iter().any(|q| q == "ppt-requires-fan-curve"))
    }

    fn active_curve(&self) -> Option<bool> {
        self.fans
            .iter()
            .try_fold(false, |any, fan| Some(any | fan.curve_active(&self.sysfs)?))
    }

    pub(super) fn write_knob(
        &self,
        found: &Found,
        value: KnobValue,
    ) -> Result<KnobValue, SetError> {
        if !self.curve_required() {
            return found.set(&self.sysfs, value);
        }
        if found.knob == Knob::PlatformProfile {
            // Even a redundant asus-wmi mode write can clear an active user
            // curve. A legacy "custom" reading means the handlers disagree.
            if self.active_curve() == Some(true)
                && matches!(&found.backend, Backend::Profile(p) if p.matches(&self.sysfs, &value))
            {
                return found.clamp(value).map_err(SetError::Invalid);
            }
            let applied = found.set(&self.sysfs, value)?;
            if self.sysfs.is_fake() {
                for fan in &self.fans {
                    fan.reset_curve(&self.sysfs).map_err(SetError::Io)?;
                }
            }
            return Ok(applied);
        }
        if !armoury_limit(found) {
            return found.set(&self.sysfs, value);
        }
        self.write_limit(|| {
            // A captured sysfs tree has no kernel to enforce the interlock.
            if self.sysfs.is_fake() && self.active_curve() != Some(true) {
                found.clamp(value.clone()).map_err(SetError::Invalid)?;
                return Err(SetError::Io(io::Error::from_raw_os_error(libc::EBUSY)));
            }
            found.set(&self.sysfs, value.clone())
        })
    }

    fn write_limit(
        &self,
        mut write: impl FnMut() -> Result<KnobValue, SetError>,
    ) -> Result<KnobValue, SetError> {
        match write() {
            Err(SetError::Io(err))
                if err.raw_os_error() == Some(libc::EBUSY)
                    && self.active_curve() == Some(false) => {}
            result => return result,
        }
        let cpu = self
            .fan("cpu")
            .map_err(|_| SetError::Io(io::Error::other("no CPU fan")))?;
        let applied = cpu
            .enable_factory_curve(&self.sysfs)
            .map_err(SetError::Io)
            .and_then(|()| write());
        if applied.is_err() {
            // The kernel may set its enabled flag before a failed WMI write.
            cpu.reset_curve(&self.sysfs).map_err(SetError::Io)?;
        }
        applied
    }

    /// Only restore an active, complete set of limits after a fan reset.
    /// Other machines and factory automatic cooling need no further writes.
    pub(super) fn limits_across_fan_reset(&self) -> Option<Vec<(Knob, KnobValue)>> {
        if !self.curve_required() || self.active_curve() != Some(true) {
            return None;
        }
        let mut limits = Vec::new();
        let mut factory = true;
        let mut previous = 0;
        for knob in LIMITS {
            let found = self.knob(knob.name()).ok()?;
            let Backend::Attr(attr) = &found.backend else {
                return None;
            };
            let KnobValue::U32(watts) = found.read(&self.sysfs)? else {
                return None;
            };
            let value = KnobValue::U32(watts);
            if !attr.is_armoury() || watts < previous || found.clamp(value.clone()).ok()? != value {
                return None;
            }
            factory &= watts == attr.default_value(&self.sysfs)?;
            previous = watts;
            limits.push((knob, value));
        }
        // A stock limit readout is also what the kernel reports before any
        // limit was set. Never write those ceilings on a fans-only reset.
        (!factory).then_some(limits)
    }
}

#[cfg(test)]
mod tests;
