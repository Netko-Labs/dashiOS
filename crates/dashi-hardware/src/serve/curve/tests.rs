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
        confirm_before: Some(Instant::now() + Duration::from_secs(30)),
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

#[test]
fn confirmation_checks_the_deadline_even_if_the_timer_has_not_run() {
    let tree = TempTree::fixture("ga403wr");
    let shared = setup(&tree);
    let token = apply_pending(&shared, -1, &[], 30).unwrap();
    shared
        .pending
        .lock()
        .unwrap()
        .as_mut()
        .unwrap()
        .confirm_before = Some(Instant::now());
    assert!(confirm(&shared, &token, Scope::FullTuning).is_err());
    assert!(confirm(&shared, &token, Scope::CurveOnly).is_err());
    assert!(!countdown::expire(&shared, &token));
    assert!(shared.pending.lock().unwrap().is_none());
}

#[test]
fn a_failed_reset_can_retry_but_cannot_be_confirmed() {
    let tree = TempTree::fixture("ga403wr");
    let shared = setup(&tree);
    let token = apply_pending(&shared, -1, &[], 30).unwrap();
    tree.file(
        "kernel/security/lockdown",
        "none [integrity] confidentiality",
    );
    assert!(countdown::expire(&shared, &token));
    assert!(confirm(&shared, &token, Scope::FullTuning).is_err());
    assert!(confirm(&shared, &token, Scope::CurveOnly).is_err());
    assert!(countdown::expire(&shared, &token));
    assert!(
        shared
            .machine
            .lock()
            .unwrap()
            .state()
            .saved_tuning()
            .is_empty()
    );
    tree.file(
        "kernel/security/lockdown",
        "[none] integrity confidentiality",
    );
    assert!(!countdown::expire(&shared, &token));
    assert!(shared.pending.lock().unwrap().is_none());
}

#[test]
fn an_old_retry_cannot_reset_a_new_trial() {
    let tree = TempTree::fixture("ga403wr");
    let shared = setup(&tree);
    let old = apply_pending(&shared, -1, &[], 30).unwrap();
    tree.file(
        "kernel/security/lockdown",
        "none [integrity] confidentiality",
    );
    assert!(countdown::expire(&shared, &old));
    tree.file(
        "kernel/security/lockdown",
        "[none] integrity confidentiality",
    );
    let new = apply_pending(&shared, -2, &[], 30).unwrap();
    assert!(!countdown::expire(&shared, &old));
    confirm(&shared, &new, Scope::CurveOnly).unwrap();
    assert_eq!(
        shared
            .machine
            .lock()
            .unwrap()
            .state()
            .saved_tuning()
            .curve_all_core,
        Some(-2)
    );
}

#[test]
fn only_a_successful_curve_replay_supersedes_a_reset() {
    let tree = TempTree::fixture("ga403wr");
    let shared = setup(&tree);
    let state = crate::state::State::for_sysfs(&Sysfs::fake(&tree.path));
    state.on_boot().unwrap();
    state
        .update_tuning(|saved| {
            saved.knobs.insert("ppt-spl".into(), serde_json::json!(35));
        })
        .unwrap();
    let token = apply_pending(&shared, -1, &[], 30).unwrap();
    tree.file(
        "kernel/security/lockdown",
        "none [integrity] confidentiality",
    );
    assert!(countdown::expire(&shared, &token));
    assert_eq!(replay(&shared)["applied"], true);
    assert!(countdown::expire(&shared, &token));
    state
        .update_tuning(|saved| saved.curve_all_core = Some(-2))
        .unwrap();
    assert_eq!(replay(&shared)["curveOptimizer"], false);
    assert!(countdown::expire(&shared, &token));
    tree.file(
        "kernel/security/lockdown",
        "[none] integrity confidentiality",
    );
    assert_eq!(replay(&shared)["curveOptimizer"], true);
    assert!(shared.pending.lock().unwrap().is_none());
    assert!(!countdown::expire(&shared, &token));
}
