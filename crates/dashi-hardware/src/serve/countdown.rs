//! The tuning countdown: a Curve Optimizer change set with `confirmWithin`
//! seconds reverts to 0 unless the trial is confirmed in time.
//! This works if the UI exits, provided the system and helper still run.

use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::thread;
use std::time::{Duration, Instant};

use super::Shared;

static NEXT_TOKEN: AtomicU64 = AtomicU64::new(1);

pub(crate) fn new_token() -> String {
    format!("co-{}", NEXT_TOKEN.fetch_add(1, Ordering::Relaxed))
}

/// Delay retries outside both locks so a caller can still apply stock or a
/// replacement curve. Only the timer for the current trial can retry.
pub(super) fn arm(shared: Arc<Shared>, token: String, until: Instant) {
    thread::spawn(move || {
        thread::sleep(until.saturating_duration_since(Instant::now()));
        let mut delay = Duration::from_secs(1);
        while expire(&shared, &token) {
            thread::sleep(delay);
            delay = (delay * 2).min(Duration::from_secs(60));
        }
    });
}

/// Serialize the token check and reset with applies and confirmations. A
/// timer for a superseded trial must never undo its replacement.
/// Return true only while this timer still owes a stock reset.
pub(super) fn expire(shared: &Shared, token: &str) -> bool {
    let machine = shared.machine.lock().expect("machine lock");
    let mut pending = shared.pending.lock().expect("trial lock");
    let Some(trial) = pending.as_mut().filter(|trial| trial.token == token) else {
        return false;
    };
    trial.confirm_before = None;
    match machine.apply_curve_optimizer(0, &[]) {
        Ok(()) => {
            *pending = None;
            eprintln!("Curve Optimizer trial expired. SMU acknowledged reset to 0.");
            false
        }
        Err(error) => {
            eprintln!("Curve Optimizer trial expired. Reset failed, retrying. {error}");
            true
        }
    }
}
