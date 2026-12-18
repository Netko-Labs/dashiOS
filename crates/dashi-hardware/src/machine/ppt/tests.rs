use std::io;

use super::{KnobValue, Machine, SetError};
use crate::sysfs::Sysfs;
use crate::sysfs::testing::TempTree;

const CPU: &str = "class/hwmon/hwmon10/pwm1_enable";
const GPU: &str = "class/hwmon/hwmon10/pwm2_enable";
const SPL: &str = "class/firmware-attributes/asus-armoury/attributes/ppt_pl1_spl/current_value";

fn g14(tree: &TempTree) -> Machine {
    let models = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/models");
    Machine::open(Sysfs::fake(&tree.path), &models)
}

fn busy() -> Result<KnobValue, SetError> {
    Err(SetError::Io(io::Error::from_raw_os_error(libc::EBUSY)))
}

#[test]
fn mode_switch_loads_factory_points_and_never_rewrites_them() {
    let tree = TempTree::fixture("ga403wr");
    let machine = g14(&tree);
    let cpu = machine.fan_curve("cpu").unwrap();
    let gpu = machine.fan_curve("gpu").unwrap();
    assert_eq!(machine.active_curve(), Some(false));
    for (mode, limit) in [
        ("balanced", "35"),
        ("low-power", "15"),
        ("performance", "50"),
    ] {
        machine.set_text("platform-profile", mode).unwrap();
        assert_eq!(machine.active_curve(), Some(false));
        machine.set_text("ppt-spl", limit).unwrap();
        assert_eq!(tree.read(SPL), limit);
        assert_eq!(tree.read(CPU), "1");
        assert_ne!(tree.read(GPU), "1");
        assert_eq!(machine.fan_curve("cpu").unwrap(), cpu);
        assert_eq!(machine.fan_curve("gpu").unwrap(), gpu);
    }
}

#[test]
fn a_successful_write_or_a_different_error_never_touches_a_fan() {
    let tree = TempTree::fixture("ga403wr");
    let machine = g14(&tree);
    let value = KnobValue::U32(35);
    assert_eq!(machine.write_limit(|| Ok(value.clone())).unwrap(), value);
    let error = machine.write_limit(|| Err(SetError::Io(io::Error::from_raw_os_error(libc::EIO))));
    assert!(error.is_err());
    assert_eq!(tree.read(CPU), "2");
    assert_eq!(tree.read(GPU), "2");
}

#[test]
fn never_enable_a_curve_for_another_model_or_a_gpu_limit() {
    let tree = TempTree::fixture("ga403wr");
    let mut machine = g14(&tree);
    machine.set_text("nv-dynamic-boost", "20").unwrap();
    assert_eq!(tree.read(CPU), "2");
    machine.model.as_mut().unwrap().quirks.clear();
    machine.set_text("ppt-spl", "35").unwrap();
    assert_eq!(tree.read(CPU), "2");
    assert_eq!(tree.read(GPU), "2");
}

#[test]
fn respect_an_active_gpu_curve_even_if_the_limit_is_busy() {
    let tree = TempTree::fixture("ga403wr");
    let machine = g14(&tree);
    tree.file(GPU, "1");
    machine.set_text("platform-profile", "balanced").unwrap();
    machine.set_text("ppt-spl", "35").unwrap();
    assert!(machine.write_limit(busy).is_err());
    assert_eq!(tree.read(GPU), "1");
    assert_eq!(tree.read(CPU), "2");
    tree.file(GPU, "unknown");
    assert!(machine.write_limit(busy).is_err());
    assert_eq!(tree.read(CPU), "2");
}

#[test]
fn a_failed_second_attempt_returns_to_automatic_and_never_loops() {
    let tree = TempTree::fixture("ga403wr");
    let machine = g14(&tree);
    let mut calls = 0;
    let result = machine.write_limit(|| {
        calls += 1;
        assert_eq!(tree.read(CPU), if calls == 1 { "2" } else { "1" });
        busy()
    });
    assert_eq!(calls, 2);
    assert!(result.is_err());
    assert_eq!(machine.active_curve(), Some(false));
    assert_eq!(tree.read(GPU), "2");
}

#[test]
fn invalid_firmware_points_do_not_enable_the_fan_or_change_limits() {
    let tree = TempTree::fixture("ga403wr");
    let machine = g14(&tree);
    tree.file("class/hwmon/hwmon10/pwm1_auto_point8_pwm", "0");
    assert!(machine.set_text("ppt-spl", "35").is_err());
    assert_eq!(machine.active_curve(), Some(false));
    assert_eq!(tree.read(SPL), "80");
}

#[test]
fn resetting_user_curves_keeps_the_active_mode_limits_but_never_imposes_the_factory_ceiling() {
    let tree = TempTree::fixture("ga403wr");
    let machine = g14(&tree);
    tree.file(GPU, "1");
    machine.reset_fan_curves().unwrap();
    assert_eq!(machine.active_curve(), Some(false));
    let limits = [("ppt-spl", 35), ("ppt-sppt", 40), ("ppt-fppt", 50)];
    for (name, watts) in limits {
        machine.set(name, KnobValue::U32(watts)).unwrap();
    }
    tree.file(GPU, "1");
    let saved = machine.limits_across_fan_reset().unwrap();
    assert_eq!(saved.len(), 3);
    machine.reset_fan_curves().unwrap();
    assert_eq!(tree.read(CPU), "1");
    assert_ne!(tree.read(GPU), "1");
    for (name, watts) in limits {
        assert_eq!(machine.get(name).unwrap(), KnobValue::U32(watts));
    }
    tree.file(SPL, "70");
    assert!(machine.limits_across_fan_reset().is_none());
}

#[test]
fn a_disagreeing_handler_still_gets_the_mode_and_wrong_types_never_arm_a_curve() {
    let tree = TempTree::fixture("ga403wr");
    let machine = g14(&tree);
    let handler = "class/platform-profile/platform-profile-1/profile";
    tree.file(GPU, "1");
    tree.file(handler, "performance");
    machine.set_text("platform-profile", "balanced").unwrap();
    assert_eq!(tree.read(handler), "balanced");
    assert_eq!(machine.active_curve(), Some(false));
    assert!(machine.set("ppt-spl", KnobValue::Bool(true)).is_err());
    assert_eq!(machine.active_curve(), Some(false));
    assert_eq!(tree.read(SPL), "80");
}
