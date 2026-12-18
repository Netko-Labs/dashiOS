//! The tuning countdown: a Curve Optimizer change set with `confirmWithin`
//! seconds reverts to 0 unless `ConfirmTuning(token)` arrives in time.
//! This works if the UI exits, provided the system and helper still run.

use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::thread;
use std::time::Duration;

use super::Shared;

static NEXT_TOKEN: AtomicU64 = AtomicU64::new(1);

pub(crate) fn new_token() -> String {
    format!("co-{}", NEXT_TOKEN.fetch_add(1, Ordering::Relaxed))
}

/// After `seconds`, if `token` is still pending (not confirmed or cleared),
/// put the Curve Optimizer back to 0.
pub(crate) fn arm(shared: Arc<Shared>, token: String, seconds: u32) {
    if seconds == 0 {
        return;
    }
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(u64::from(seconds)));
        expire(&shared, &token);
    });
}

/// Serialize the token check and reset with applies and confirmations. A
/// timer for a superseded trial must never undo its replacement.
pub(super) fn expire(shared: &Shared, token: &str) {
    let machine = shared.machine.lock().expect("machine lock");
    let mut pending = shared.pending.lock().expect("trial lock");
    if pending.as_ref().is_some_and(|trial| trial.token == token) {
        *pending = None;
        match machine.apply_curve_optimizer(0, &[]) {
            Ok(()) => eprintln!("Curve Optimizer trial expired. SMU acknowledged reset to 0."),
            Err(error) => eprintln!("Curve Optimizer trial expired. Reset failed: {error}"),
        }
    }
}
