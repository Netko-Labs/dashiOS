//! One P0 clock at a time, never restored on boot or included in a profile.
//! Every exit after an attempted write restores the previous offset unless
//! the user kept a verified change. A different intervening setting wins.
use serde::Serialize;

#[derive(Debug, Clone, Copy, Eq, PartialEq)]
#[repr(u32)]
pub(super) enum Domain {
    Graphics = 0,
    Memory = 2,
}

#[derive(Debug, Clone, Copy, Eq, PartialEq, Serialize)]
pub(super) struct Offset {
    pub min: i32,
    pub max: i32,
    pub current: i32,
}

impl Offset {
    pub fn usable(self) -> bool {
        self.min < self.max
            && self.min >= -10_000
            && self.max <= 10_000
            && (self.min..=self.max).contains(&0)
            && (self.min..=self.max).contains(&self.current)
    }
}

#[derive(Debug, Serialize)]
pub(super) struct Report {
    pub id: String,
    pub graphics: Option<Offset>,
    pub memory: Option<Offset>,
}

#[derive(Debug, PartialEq, Eq)]
pub(super) struct Change {
    pub id: String,
    pub domain: Domain,
    pub before: i32,
    pub after: i32,
}

pub(super) trait Clock {
    fn id(&self) -> Result<String, String>;
    fn get(&self, domain: Domain) -> Result<Offset, String>;
    fn set(&self, domain: Domain, value: i32) -> Result<(), String>;
}

pub(super) fn inspect(gpu: &impl Clock) -> Result<Report, String> {
    let id = gpu.id()?;
    let graphics = gpu.get(Domain::Graphics).ok().filter(|o| o.usable());
    let memory = gpu.get(Domain::Memory).ok().filter(|o| o.usable());
    if graphics.is_none() && memory.is_none() {
        return Err("This driver did not report adjustable P0 clock offsets.".into());
    }
    Ok(Report {
        id,
        graphics,
        memory,
    })
}

struct Rollback<'a, C: Clock> {
    gpu: &'a C,
    change: &'a Change,
    armed: bool,
}

impl<C: Clock> Rollback<'_, C> {
    fn restore(&mut self) -> Result<(), String> {
        self.armed = false;
        let c = self.change;
        if let Ok(now) = self.gpu.get(c.domain) {
            if now.current == c.before {
                return Ok(());
            }
            if now.current != c.after {
                return Err("Another tool changed the clock. Check its current value.".into());
            }
        }
        let failed = "Could not restore the clock. Check it and restart the computer if necessary.";
        self.gpu.set(c.domain, c.before).map_err(|_| failed)?;
        match self.gpu.get(c.domain) {
            Ok(value) if value.current == c.before => Ok(()),
            _ => Err(failed.into()),
        }
    }
}

impl<C: Clock> Drop for Rollback<'_, C> {
    fn drop(&mut self) {
        if self.armed {
            let _ = self.restore();
        }
    }
}

pub(super) fn attempt(
    gpu: &impl Clock,
    c: &Change,
    confirm: impl FnOnce() -> bool,
) -> Result<bool, String> {
    if gpu.id()? != c.id {
        return Err("The graphics card changed. Read the clocks again.".into());
    }
    let offset = gpu.get(c.domain)?;
    if !offset.usable() || offset.current != c.before {
        return Err("The clock changed. Read the clocks again.".into());
    }
    if c.before == c.after || !(offset.min..=offset.max).contains(&c.after) {
        return Err("Choose a different offset within the driver limits.".into());
    }
    let mut undo = Rollback {
        gpu,
        change: c,
        armed: true,
    };
    if let Err(error) = gpu.set(c.domain, c.after) {
        undo.restore()?;
        return Err(error);
    }
    if !matches!(gpu.get(c.domain), Ok(now) if now.current == c.after) {
        undo.restore()?;
        return Err("The driver did not confirm the requested clock.".into());
    }
    if confirm() {
        if !matches!(gpu.get(c.domain), Ok(now) if now.current == c.after) {
            undo.restore()?;
            return Err("The clock changed during the trial.".into());
        }
        undo.armed = false;
        return Ok(true);
    }
    undo.restore()?;
    Ok(false)
}
