//! The Curve Optimizer's confirm-or-revert flow: apply now, hold the change
//! as pending, and save the requested settings on confirmation.

use std::sync::Arc;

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
    let trial = Pending {
        token: token.clone(),
        all_core: pairs.is_empty().then_some(all_core),
        per_core: pairs,
    };
    *shared.pending.lock().expect("trial lock") = (confirm_within > 0).then_some(trial);
    countdown::arm(Arc::clone(shared), token.clone(), confirm_within);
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
        .filter(|trial| trial.token == token)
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
mod tests {
    use super::*;
    use crate::machine::Machine;
    use crate::sysfs::{Sysfs, testing::TempTree};
    use std::sync::Mutex;

    fn setup(tree: &TempTree) -> Arc<Shared> {
        let sysfs = Sysfs::fake(&tree.path);
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/models");
        Arc::new(Shared {
            machine: Mutex::new(Machine::open(sysfs.clone(), &path)),
            pending: Mutex::new(None),
            monitors: crate::ddc::monitors(&sysfs),
            mice: crate::mice::mice(&sysfs),
        })
    }

    #[test]
    fn a_stale_timer_cannot_revert_or_confirm_the_current_trial() {
        let tree = TempTree::fixture("ga403wr");
        let shared = setup(&tree);
        *shared.pending.lock().unwrap() = Some(Pending {
            token: "current".into(),
            all_core: None,
            per_core: vec![(0, -2), (1, -1)],
        });
        countdown::expire(&shared, "stale");
        assert!(confirm(&shared, "stale", Scope::CurveOnly).is_err());
        confirm(&shared, "current", Scope::FullTuning).unwrap();
        assert!(confirm(&shared, "current", Scope::CurveOnly).is_err());
        let machine = shared.machine.lock().unwrap();
        let saved = machine.state().saved_tuning();
        assert_eq!(saved.curve_per_core.get(&1), Some(&-1));
        assert!(!is_restore(&machine, 0, &[(0, -2), (1, -1)]));
        machine.state().on_boot().unwrap();
        assert!(is_restore(&machine, 0, &[(0, -2), (1, -1), (2, 0)]));
        assert!(!is_restore(&machine, 0, &[(0, -2), (1, -3)]));
    }

    #[test]
    fn an_expired_trial_cannot_be_saved_and_leaves_no_offsets_on_disk() {
        let tree = TempTree::fixture("ga403wr");
        let shared = setup(&tree);
        let token = apply_pending(&shared, -1, &[], 20).unwrap();
        countdown::expire(&shared, &token);
        assert!(confirm(&shared, &token, Scope::CurveOnly).is_err());
        assert!(confirm(&shared, &token, Scope::FullTuning).is_err());
        assert!(shared.pending.lock().unwrap().is_none());
        let machine = shared.machine.lock().unwrap();
        assert!(machine.state().saved_tuning().is_empty());
    }

    #[test]
    fn curve_only_survives_clean_login_and_wake_and_respects_boot_guard() {
        let tree = TempTree::fixture("ga403wr");
        let shared = setup(&tree);
        let token = apply_pending(&shared, -15, &[], 30).unwrap();
        confirm(&shared, &token, Scope::CurveOnly).unwrap();
        assert!(confirm(&shared, &token, Scope::FullTuning).is_err());
        countdown::expire(&shared, &token);

        // Reopen the fixture as another service instance would after a reboot.
        let next = setup(&tree);
        let machine = next.machine.lock().unwrap();
        let state = machine.state();
        assert!(state.on_boot().unwrap().clean_boot);
        let saved = state.saved_tuning();
        assert_eq!(saved.curve_all_core, Some(-15));
        assert!(saved.knobs.is_empty() && saved.curve_per_core.is_empty());
        for _ in 0..2 {
            let replay = machine.apply_saved_tuning();
            assert_eq!(replay["applied"], true);
            assert_eq!(replay["curveOptimizer"], true);
            assert_eq!(replay["knobs"], serde_json::json!([]));
            assert_eq!(state.saved_tuning(), saved);
        }
        state.on_clean().unwrap();
        assert!(state.on_boot().unwrap().clean_boot);
        assert_eq!(state.saved_tuning(), saved);
        assert!(state.on_boot().unwrap().reset);
        assert!(state.saved_tuning().is_empty());
        assert_eq!(machine.apply_saved_tuning()["applied"], false);
    }

    #[test]
    fn curve_only_preserves_saved_limits_and_replaces_the_previous_curve() {
        let tree = TempTree::fixture("ga403wr");
        let shared = setup(&tree);
        let mut original = crate::state::SavedTuning::default();
        original.knobs.insert("ppt-spl".into(), 27.into());
        original.knobs.insert("nv-dynamic-boost".into(), 5.into());
        shared
            .machine
            .lock()
            .unwrap()
            .state()
            .save_tuning(&original)
            .unwrap();

        let token = apply_pending(&shared, 0, &[0, -2], 30).unwrap();
        confirm(&shared, &token, Scope::CurveOnly).unwrap();
        let saved = shared.machine.lock().unwrap().state().saved_tuning();
        assert_eq!(saved.curve_per_core.get(&1), Some(&-2));
        assert_eq!(saved.knobs, original.knobs);
        let token = apply_pending(&shared, -15, &[], 30).unwrap();
        confirm(&shared, &token, Scope::CurveOnly).unwrap();
        let saved = shared.machine.lock().unwrap().state().saved_tuning();
        assert_eq!(saved.curve_all_core, Some(-15));
        assert!(saved.curve_per_core.is_empty());
        assert_eq!(saved.knobs, original.knobs);
        let token = apply_pending(&shared, 0, &[], 30).unwrap();
        confirm(&shared, &token, Scope::CurveOnly).unwrap();
        assert_eq!(
            shared.machine.lock().unwrap().state().saved_tuning(),
            original
        );
    }

    #[test]
    fn unreadable_settings_preserve_the_file_and_the_reset_timer() {
        let tree = TempTree::fixture("ga403wr");
        let shared = setup(&tree);
        let state = shared
            .machine
            .lock()
            .unwrap()
            .state()
            .dir()
            .join("state.json");
        std::fs::create_dir_all(state.parent().unwrap()).unwrap();
        std::fs::write(&state, "{").unwrap();
        let token = apply_pending(&shared, -15, &[], 30).unwrap();
        assert!(confirm(&shared, &token, Scope::CurveOnly).is_err());
        assert_eq!(std::fs::read_to_string(&state).unwrap(), "{");
        assert!(shared.pending.lock().unwrap().is_some());
        countdown::expire(&shared, &token);
        assert!(shared.pending.lock().unwrap().is_none());
    }

    #[test]
    fn new_values_always_require_a_countdown() {
        let tree = TempTree::fixture("ga403wr");
        let shared = setup(&tree);
        assert!(apply_pending(&shared, -3, &[], 0).is_err());
        assert!(apply_pending(&shared, 0, &[-3; 12], 0).is_err());
        assert!(apply_pending(&shared, 0, &[0; 13], 30).is_err());
        assert!(shared.pending.lock().unwrap().is_none());
        assert!(is_restore(&shared.machine.lock().unwrap(), 0, &[]));
    }
}
