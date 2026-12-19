//! The Curve Optimizer's confirm-or-revert flow: apply now, hold the change
//! as pending, and save the requested settings on confirmation.

use std::sync::Arc;
use std::time::{Duration, Instant};

use zbus::fdo;

use super::convert::to_fdo;
use super::{Pending, Shared, countdown};

/// Apply an offset now and arm the revert countdown; returns the
/// confirmation token.
pub(super) fn apply_pending(
    shared: &Arc<Shared>,
    all_core: i32,
    per_core: &[i32],
    confirm_within: u32,
) -> fdo::Result<String> {
    let machine = shared.machine.lock().expect("machine lock");
    if per_core.len() > crate::smu::core_count(&machine.sysfs) as usize {
        return Err(fdo::Error::InvalidArgs("Too many core offsets".into()));
    }
    let pairs: Vec<(u32, i32)> = per_core
        .iter()
        .enumerate()
        .map(|(i, &v)| (i as u32, v))
        .collect();
    if confirm_within == 0 && !is_restore(&machine, all_core, &pairs) {
        return Err(fdo::Error::InvalidArgs(
            "New offsets need a countdown".into(),
        ));
    }
    machine
        .apply_curve_optimizer(if pairs.is_empty() { all_core } else { 0 }, &pairs)
        .map_err(to_fdo)?;
    let token = countdown::new_token();
    let until = Instant::now() + Duration::from_secs(u64::from(confirm_within));
    let trial = Pending {
        token: token.clone(),
        confirm_before: Some(until),
        all_core: pairs.is_empty().then_some(all_core),
        per_core: pairs,
    };
    *shared.pending.lock().expect("trial lock") = (confirm_within > 0).then_some(trial);
    if confirm_within > 0 {
        countdown::arm(Arc::clone(shared), token.clone(), until);
    }
    Ok(token)
}

fn is_restore(machine: &crate::machine::Machine, all: i32, pairs: &[(u32, i32)]) -> bool {
    if all == 0 && pairs.iter().all(|(_, offset)| *offset == 0) {
        return true;
    }
    let state = machine.state();
    if !state.last_boot().clean_boot {
        return false;
    }
    let saved = state.saved_tuning();
    if pairs.is_empty() {
        return saved.curve_all_core == Some(all) && saved.curve_per_core.is_empty();
    }
    saved
        .curve_per_core
        .iter()
        .all(|(&i, &value)| pairs.get(i as usize) == Some(&(i, value)))
        && pairs
            .iter()
            .all(|(i, value)| saved.curve_per_core.get(i).copied().unwrap_or(0) == *value)
}

/// Login and wake can supersede a trial, including a failed stock reset.
/// Keep the machine locked until its old timer has been retired.
pub(super) fn replay(shared: &Shared) -> serde_json::Value {
    let machine = shared.machine.lock().expect("machine lock");
    let (report, replaced_curve) = machine.replay_tuning();
    if replaced_curve {
        *shared.pending.lock().expect("trial lock") = None;
    }
    report
}

pub(super) enum Scope {
    FullTuning,
    CurveOnly,
}

/// Both methods consume the same pending trial. Keep the timer armed on error.
pub(super) fn confirm(shared: &Shared, token: &str, scope: Scope) -> fdo::Result<()> {
    let machine = shared.machine.lock().expect("machine lock");
    let mut pending = shared.pending.lock().expect("trial lock");
    let trial = pending
        .as_ref()
        .filter(|trial| {
            trial.token == token && trial.confirm_before.is_some_and(|end| Instant::now() < end)
        })
        .ok_or_else(|| fdo::Error::InvalidArgs("no such token (it may have timed out)".into()))?;
    match scope {
        Scope::FullTuning => {
            let tuning = machine.tuning_snapshot(trial.all_core, &trial.per_core);
            machine.state().save_tuning(&tuning)
        }
        Scope::CurveOnly => machine.state().update_tuning(|saved| {
            // A stock curve clears only the offset. Keep the saved power and GPU
            // limits, even when the active profile currently uses different ones.
            saved.curve_all_core = trial.all_core.filter(|&offset| offset != 0);
            saved.curve_per_core = trial
                .per_core
                .iter()
                .copied()
                .filter(|&(_, offset)| offset != 0)
                .collect();
        }),
    }
    .map_err(|e| fdo::Error::Failed(e.to_string()))?;
    *pending = None;
    Ok(())
}

#[cfg(test)]
mod tests;
