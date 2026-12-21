//! `Mice.List()`'s JSON (docs/hardware.md, "Mice"): who drives the mice,
//! and each connected one with what it has. A setting shows what Dashi
//! set, else what the mouse said; no serial number or unit id is read out.

use serde_json::{Value, json};

use super::caps::{Caps, Dpi};
use super::discover::Kind;
use super::known::{Driver, Shared, View};
use super::settings::{MouseSettings, control_key};

pub(crate) fn list(state: &Shared) -> Value {
    let mut seen = Vec::new();
    let mut mice = Vec::new();
    for view in state.mice.values() {
        // Two of one model show once: they share their settings.
        if seen.contains(&view.key) {
            continue;
        }
        seen.push(view.key.clone());
        mice.push(mouse(view, state.settings.get(&view.key)));
    }
    let (driver, by) = match &state.driver {
        Driver::Nobody => ("none", None),
        Driver::Dashi(_) => ("dashi", None),
        Driver::Other(name) => ("other", Some(name.clone())),
    };
    json!({"driver": driver, "drivenBy": by, "mice": mice})
}

/// The JSON of the first mouse of model `key`, or null.
pub(crate) fn mouse_of(state: &Shared, key: &str) -> Value {
    state
        .mice
        .values()
        .find(|view| view.key == key)
        .map_or(Value::Null, |view| mouse(view, state.settings.get(key)))
}

fn dpi_json(dpi: &Dpi, set: Option<u16>) -> Value {
    let value = set.unwrap_or(dpi.value);
    let steps: Vec<u16> = dpi.choices.windows(2).map(|w| w[1] - w[0]).collect();
    match (dpi.choices.first(), dpi.choices.last(), steps.first()) {
        (Some(min), Some(max), Some(step)) if steps.iter().all(|s| s == step) => {
            json!({"value": value, "min": min, "max": max, "step": step})
        }
        _ => json!({"value": value, "choices": dpi.choices}),
    }
}

fn mouse(view: &View, saved: Option<&MouseSettings>) -> Value {
    let default = MouseSettings::default();
    let set = saved.unwrap_or(&default);
    let caps: &Caps = &view.caps;
    let connection = match view.kind {
        Kind::Bolt => "bolt",
        Kind::Unifying => "unifying",
        Kind::Bluetooth(_) => "bluetooth",
    };
    let buttons: Vec<Value> = caps
        .controls
        .iter()
        .filter(|control| control.settable())
        .map(|control| {
            json!({
                "control": control_key(control.cid),
                "action": set.action(control.cid),
                "movement": control.raw_xy,
            })
        })
        .collect();
    let smart_shift = caps.smart_shift.map(|shift| {
        let threshold = set.smart_shift.unwrap_or(match shift.threshold {
            0xFF => 0,
            n => n,
        });
        json!({"value": threshold, "min": 0, "max": 254, "freeSpin": set.free_spin.unwrap_or(shift.free_spin)})
    });
    json!({
        "id": view.key,
        "name": view.name,
        "connection": connection,
        "online": view.online,
        "battery": caps.battery.map(|b| b.json()),
        "dpi": caps.dpi.as_ref().map(|dpi| dpi_json(dpi, set.dpi)),
        "smartShift": smart_shift,
        "hiResScroll": caps.wheel.map(|w| set.hi_res_scroll.unwrap_or(w.hi_res())),
        "invertScroll": caps.wheel.map(|w| set.invert_scroll.unwrap_or(w.inverted())),
        "invertThumbWheel": caps.thumb_wheel.map(|t| set.invert_thumb_wheel.unwrap_or(t.inverted)),
        "hosts": caps.hosts.as_ref().map(|h| json!({"count": h.count, "current": h.current, "paired": h.paired})),
        "buttons": buttons,
    })
}
