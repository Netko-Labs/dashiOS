//! The Curve Optimizer itself: what the machine allows (`probe`) and the
//! offsets it takes, over an SMN backend.

use super::cpuid;
use super::encode::{OFFSET_MAX, OFFSET_MIN};
use super::host::{core_count, kernel_lockdown};
use super::mailbox::{self, Mp1};
use super::smn::Smn;
use crate::model::Model;
use crate::sysfs::Sysfs;

/// Why the Curve Optimizer is unavailable, if it is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Unavailable {
    UnsupportedCpu,
    Lockdown,
    PciAccess,
    Rejected,
    NotInDatabase,
}

impl Unavailable {
    pub(crate) fn reason(self) -> &'static str {
        match self {
            Unavailable::UnsupportedCpu => "unsupported-cpu",
            Unavailable::Lockdown => "lockdown",
            Unavailable::PciAccess => "pci-access",
            Unavailable::Rejected => "rejected",
            Unavailable::NotInDatabase => "not-in-database",
        }
    }
}

/// What the Curve Optimizer can do on this machine.
#[derive(Clone, Debug)]
pub(crate) struct Capability {
    /// The offset range, from the model, clamped to the 20-bit encoding.
    pub(crate) range: (i32, i32),
    pub(crate) per_core: bool,
    pub(crate) cores: u32,
}

/// The Curve Optimizer, over an SMN backend (the real root complex, or a
/// simulated SMU for `--sysfs-root` and tests).
pub(crate) struct CurveOptimizer {
    smn: Box<dyn Smn>,
    mp1: Mp1,
    cores: u32,
}

impl Capability {
    /// Reading the UI must leave any active offsets intact. Opening the
    /// mailbox and its zero-offset test are reserved for authorized writes.
    pub(crate) fn inspect(
        sysfs: &Sysfs,
        model: Option<&Model>,
    ) -> Result<(Self, Mp1), Unavailable> {
        let undervolt = model
            .and_then(|m| m.undervolt.as_ref())
            .ok_or(Unavailable::NotInDatabase)?;
        // Fake trees drive SimSmu, whose mailbox is always Strix Point.
        // This also exercises the checks on CI and non-AMD VM hosts.
        let family = if sysfs.is_fake() {
            mailbox::Family::StrixPoint
        } else {
            cpuid::detect_family().ok_or(Unavailable::UnsupportedCpu)?
        };
        let mp1 = mailbox::for_family(family).ok_or(Unavailable::UnsupportedCpu)?;
        if kernel_lockdown(sysfs) {
            return Err(Unavailable::Lockdown);
        }
        let range = (
            undervolt.cpu[0].clamp(OFFSET_MIN, OFFSET_MAX),
            undervolt.cpu[1].clamp(OFFSET_MIN, OFFSET_MAX),
        );
        let capability = Capability {
            range,
            per_core: undervolt.per_core,
            cores: core_count(sysfs),
        };
        Ok((capability, mp1))
    }

    pub(crate) fn validate(&self, all: i32, per_core: &[(u32, i32)]) -> Result<(), String> {
        let valid = |value| (self.range.0..=self.range.1).contains(&value);
        if per_core.is_empty() {
            return valid(all)
                .then_some(())
                .ok_or_else(|| format!("{all} is outside {}..{}", self.range.0, self.range.1));
        }
        if !self.per_core || per_core.len() > self.cores as usize {
            return Err("unsupported number of per-core offsets".into());
        }
        for &(core, offset) in per_core {
            if core >= self.cores
                || !valid(offset)
                || super::encode::per_core_arg(core, offset).is_err()
            {
                return Err(format!("invalid offset {offset} for core {core}"));
            }
        }
        Ok(())
    }
}

impl CurveOptimizer {
    /// Only reached by an authorized apply, with validated offsets.
    pub(crate) fn probe(
        sysfs: &Sysfs,
        model: Option<&Model>,
        smn: Box<dyn Smn>,
    ) -> Result<(CurveOptimizer, Capability), Unavailable> {
        let (capability, mp1) = Capability::inspect(sysfs, model)?;
        let mut co = CurveOptimizer {
            smn,
            mp1,
            cores: capability.cores,
        };
        // An inaccessible PCI register is distinct from kernel lockdown,
        // which inspect checks before any mailbox writes.
        if !mailbox::writable(co.smn.as_mut(), &mp1).map_err(|err| {
            eprintln!("Curve Optimizer PCI check failed: {err}");
            Unavailable::PciAccess
        })? {
            return Err(Unavailable::PciAccess);
        }
        if let Err(err) = mailbox::set_all_core(co.smn.as_mut(), &mp1, 0) {
            eprintln!("Curve Optimizer stock command failed: {err}");
            return Err(Unavailable::Rejected);
        }
        Ok((co, capability))
    }

    pub(crate) fn set_all_core(&mut self, offset: i32) -> Result<(), String> {
        mailbox::set_all_core(self.smn.as_mut(), &self.mp1, offset)
    }

    pub(crate) fn set_per_core(&mut self, core: u32, offset: i32) -> Result<(), String> {
        if core >= self.cores {
            return Err(format!("core {core} is out of range (0..{})", self.cores));
        }
        mailbox::set_per_core(self.smn.as_mut(), &self.mp1, core, offset)
    }
}
