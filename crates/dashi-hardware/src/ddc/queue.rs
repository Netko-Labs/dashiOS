//! A monitor's waiting writes: the newest value per control, and whether
//! its thread should stop. One per plug-in.

use std::collections::BTreeMap;
use std::sync::{Condvar, Mutex, MutexGuard};

use super::controls::Control;

#[derive(Default)]
pub(super) struct Pending {
    pub(super) writes: BTreeMap<Control, u16>,
    pub(super) stop: bool,
    /// Writes taken and not yet read back.
    pub(super) busy: bool,
}

#[derive(Default)]
pub(super) struct Queue {
    pub(super) pending: Mutex<Pending>,
    pub(super) wake: Condvar,
}

impl Queue {
    pub(super) fn pending(&self) -> MutexGuard<'_, Pending> {
        self.pending
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub(super) fn stop(&self) {
        self.pending().stop = true;
        self.wake.notify_all();
    }
}
