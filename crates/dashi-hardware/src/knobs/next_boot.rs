//! A firmware attribute never written while the system runs: the switch
//! that turns the graphics card off (`dgpu_disable`). The firmware acts on a
//! write at once, ejecting the card under its driver, and NVIDIA's driver
//! waits for the card's last user before letting go, so a write in a session
//! can hang the next reboot (docs/hardware.md, "The graphics card switch").
//! A `Set` records what it should be after the next restart; the shutdown
//! step (`card_switch.rs`) writes it once nothing holds the card.

use serde_json::{Map, json};

use super::Kind;
use super::attrs::Attr;
use super::found::SetError;
use super::value::Value;
use crate::state::State;
use crate::sysfs::Sysfs;

/// What the firmware has now.
pub(super) fn firmware(attr: &Attr, sysfs: &Sysfs) -> Option<bool> {
    match attr.read(sysfs, Kind::Bool)? {
        Value::Bool(on) => Some(on),
        _ => None,
    }
}

/// What it will be after the next restart: the change waiting, else the
/// firmware's own.
pub(super) fn read(attr: &Attr, sysfs: &Sysfs) -> Option<Value> {
    let waiting = State::for_sysfs(sysfs).card_switch().target;
    waiting.or_else(|| firmware(attr, sysfs)).map(Value::Bool)
}

/// Keep `value` for the next shutdown; the firmware's own value is no change.
pub(super) fn plan(attr: &Attr, sysfs: &Sysfs, value: &Value) -> Result<(), SetError> {
    let Value::Bool(off) = *value else {
        return Err(SetError::Invalid("dgpu-disable: true or false".into()));
    };
    // MUX 0 gives the screen to the card: the firmware refuses to turn it off.
    if off && attr.beside(sysfs, "gpu_mux_mode").as_deref() == Some("0") {
        return Err(SetError::Invalid(
            "dgpu-disable: the screen runs on the graphics card (gpu-mux is 0)".into(),
        ));
    }
    let state = State::for_sysfs(sysfs);
    let mut switch = state.card_switch();
    switch.target = (firmware(attr, sysfs) != Some(off)).then_some(off);
    switch.held_by.clear();
    state.save_card_switch(&switch).map_err(SetError::Io)
}

/// `Describe`'s extras: whether a restart is needed, and what kept the last
/// shutdown from making the change.
pub(super) fn describe(attr: &Attr, sysfs: &Sysfs, out: &mut Map<String, serde_json::Value>) {
    let switch = State::for_sysfs(sysfs).card_switch();
    let pending = switch
        .target
        .is_some_and(|target| firmware(attr, sysfs) != Some(target));
    out.insert("pendingReboot".into(), json!(pending));
    if pending && !switch.held_by.is_empty() {
        out.insert("heldBy".into(), json!(switch.held_by));
    }
}
