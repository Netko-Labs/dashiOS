//! What Dashi sets on a model of mouse, kept in `mice.json` and sent again
//! each time one connects or wakes; a setting never set is left as the
//! mouse has it. A button's action is a name the shell carries out
//! (docs/hardware.md, "Mice"): the service only diverts the button and
//! says what it did.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::caps::{Caps, GESTURE_BUTTON};

/// The actions a button can have, besides `shortcut:<chord>`.
pub(crate) const ACTIONS: [&str; 11] = [
    "native",
    "overview",
    "desktop-next",
    "desktop-previous",
    "launcher",
    "media-play-pause",
    "media-next",
    "media-previous",
    "volume-up",
    "volume-down",
    "volume-mute",
];

/// The prefix of a key chord sent to the focused window (`shortcut:ctrl+shift+z`).
pub(crate) const SHORTCUT: &str = "shortcut:";

/// A valid action name, or why not.
pub(crate) fn check_action(action: &str) -> Result<(), String> {
    if ACTIONS.contains(&action) {
        return Ok(());
    }
    let chord = action.strip_prefix(SHORTCUT).unwrap_or("");
    let fine = !chord.is_empty()
        && chord.len() <= 48
        && chord
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'-' | b'_'))
        && !chord.starts_with('+')
        && !chord.ends_with('+');
    if fine {
        Ok(())
    } else {
        Err(format!(
            "“{action}” is not a button action ({}, or shortcut:KEYS)",
            ACTIONS.join(", ")
        ))
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub(crate) struct MouseSettings {
    pub(crate) dpi: Option<u16>,
    /// 1 to 254 quarter turns a second; 0 keeps the wheel where it is (0xFF).
    pub(crate) smart_shift: Option<u8>,
    pub(crate) free_spin: Option<bool>,
    pub(crate) hi_res_scroll: Option<bool>,
    pub(crate) invert_scroll: Option<bool>,
    pub(crate) invert_thumb_wheel: Option<bool>,
    /// Control id (hex, `c3`) → action.
    pub(crate) buttons: BTreeMap<String, String>,
}

/// A control id as a key: lowercase hex without zeros in front (`c3`).
pub(crate) fn control_key(cid: u16) -> String {
    format!("{cid:x}")
}

pub(crate) fn parse_control(key: &str) -> Option<u16> {
    let key = key.strip_prefix("0x").unwrap_or(key);
    (!key.is_empty() && key.len() <= 4)
        .then(|| u16::from_str_radix(key, 16).ok())
        .flatten()
}

impl MouseSettings {
    /// What `cid` does: its saved action, else Overview for the gesture button, else the mouse's own.
    pub(crate) fn action(&self, cid: u16) -> &str {
        match self.buttons.get(&control_key(cid)) {
            Some(action) => action,
            None if cid == GESTURE_BUTTON => "overview",
            None => "native",
        }
    }

    /// Settings read back from disk, with anything invalid dropped.
    pub(crate) fn sanitized(mut self) -> Self {
        self.buttons
            .retain(|key, action| parse_control(key).is_some() && check_action(action).is_ok());
        self.smart_shift = self.smart_shift.map(|n| n.min(254));
        self
    }
}

/// One `Set` value, as the wire gives it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum Input {
    Bool(bool),
    Int(i64),
}

/// Apply `key = input` to `settings`, checked and clamped against what the mouse has.
pub(crate) fn put(
    settings: &mut MouseSettings,
    caps: &Caps,
    key: &str,
    input: &Input,
) -> Result<(), String> {
    let missing = || format!("this mouse has no {key}");
    match (key, input) {
        ("dpi", Input::Int(n)) => {
            let dpi = caps.dpi.as_ref().ok_or_else(missing)?;
            settings.dpi = Some(dpi.nearest(*n));
        }
        ("smartShift", Input::Int(n)) => {
            caps.smart_shift.ok_or_else(missing)?;
            settings.smart_shift = Some(u8::try_from((*n).clamp(0, 254)).unwrap_or(0));
        }
        ("freeSpin", Input::Bool(b)) => {
            caps.smart_shift.ok_or_else(missing)?;
            settings.free_spin = Some(*b);
        }
        ("hiResScroll", Input::Bool(b)) => {
            caps.wheel.ok_or_else(missing)?;
            settings.hi_res_scroll = Some(*b);
        }
        ("invertScroll", Input::Bool(b)) => {
            caps.wheel.ok_or_else(missing)?;
            settings.invert_scroll = Some(*b);
        }
        ("invertThumbWheel", Input::Bool(b)) => {
            caps.thumb_wheel.ok_or_else(missing)?;
            settings.invert_thumb_wheel = Some(*b);
        }
        ("dpi" | "smartShift", _) => return Err(format!("{key}: expected a number")),
        ("freeSpin" | "hiResScroll" | "invertScroll" | "invertThumbWheel", _) => {
            return Err(format!("{key}: expected a boolean"));
        }
        _ => return Err(format!("{key} is not a mouse setting")),
    }
    Ok(())
}

/// Give `control` the action `action`, if the mouse lets it be set.
pub(crate) fn put_button(
    settings: &mut MouseSettings,
    caps: &Caps,
    control: &str,
    action: &str,
) -> Result<(), String> {
    check_action(action)?;
    let cid = parse_control(control).ok_or_else(|| format!("“{control}” is not a control id"))?;
    let found = caps.controls.iter().find(|c| c.cid == cid);
    if !found.is_some_and(|c| c.settable()) {
        return Err(format!(
            "control {control} can't be given an action on this mouse"
        ));
    }
    settings.buttons.insert(control_key(cid), action.to_owned());
    Ok(())
}
