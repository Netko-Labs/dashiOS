//! A mouse's settings as read, decoded from the reply bytes (layouts from
//! Logitech's feature documents; checked against the 3S's recorded replies
//! in `tests.rs`), and how each reads as JSON.

use serde_json::{Value, json};

/// The 3S's thumb gesture button: Overview by default (D1673).
pub(crate) const GESTURE_BUTTON: u16 = 0x00C3;
/// The left and right buttons: never diverted, so the mouse always clicks.
pub(crate) const PRIMARY_BUTTONS: [u16; 2] = [0x0050, 0x0051];

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Caps {
    pub(crate) dpi: Option<Dpi>,
    pub(crate) smart_shift: Option<SmartShift>,
    pub(crate) wheel: Option<Wheel>,
    pub(crate) thumb_wheel: Option<ThumbWheel>,
    pub(crate) controls: Vec<Control>,
    pub(crate) hosts: Option<Hosts>,
    pub(crate) battery: Option<Battery>,
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Dpi {
    pub(crate) value: u16,
    /// Every DPI the sensor takes, rising.
    pub(crate) choices: Vec<u16>,
}

impl Dpi {
    /// The choice nearest `asked`.
    pub(crate) fn nearest(&self, asked: i64) -> u16 {
        self.choices
            .iter()
            .copied()
            .min_by_key(|choice| (i64::from(*choice) - asked).abs())
            .unwrap_or(self.value)
    }
}

/// A DPI list (0x2201 function 1, after the sensor byte): big-endian values
/// up to a zero; `0xE000 | step` between two values is every step from one
/// to the other.
pub(crate) fn dpi_list(bytes: &[u8]) -> Vec<u16> {
    let words: Vec<u16> = bytes
        .as_chunks::<2>()
        .0
        .iter()
        .map(|pair| u16::from_be_bytes(*pair))
        .take_while(|word| *word != 0)
        .collect();
    let mut out: Vec<u16> = Vec::new();
    let mut i = 0;
    while i < words.len() {
        let word = words[i];
        if word >> 13 == 0b111 {
            let step = word & 0x1FFF;
            let (Some(&start), Some(&end)) = (out.last(), words.get(i + 1)) else {
                return Vec::new();
            };
            if step == 0 || end <= start {
                return Vec::new();
            }
            let mut next = u32::from(start) + u32::from(step);
            while next < u32::from(end) {
                out.push(u16::try_from(next).unwrap_or(end));
                next += u32::from(step);
            }
            out.push(end);
            i += 2;
        } else {
            out.push(word);
            i += 1;
        }
    }
    out.sort_unstable();
    out.dedup();
    out
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct SmartShift {
    /// The wheel spins free (1) rather than clicks (2).
    pub(crate) free_spin: bool,
    /// Quarter turns a second that free the wheel; 0xFF never.
    pub(crate) threshold: u8,
    /// 0x2111 rather than 0x2110.
    pub(crate) enhanced: bool,
}

impl SmartShift {
    pub(crate) fn from_reply(reply: &[u8; 16], enhanced: bool) -> Self {
        Self {
            free_spin: reply[0] == 1,
            threshold: reply[1],
            enhanced,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Wheel {
    /// The mode byte and the two after it, as read: bits Dashi doesn't name are kept.
    pub(crate) mode: [u8; 3],
}

impl Wheel {
    pub(crate) const HI_RES: u8 = 0x02;
    pub(crate) const INVERT: u8 = 0x04;

    pub(crate) fn from_reply(reply: &[u8; 16]) -> Self {
        Self {
            mode: [reply[0], reply[1], reply[2]],
        }
    }

    pub(crate) fn hi_res(&self) -> bool {
        self.mode[0] & Self::HI_RES != 0
    }

    pub(crate) fn inverted(&self) -> bool {
        self.mode[0] & Self::INVERT != 0
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct ThumbWheel {
    pub(crate) inverted: bool,
}

impl ThumbWheel {
    pub(crate) fn from_reply(reply: &[u8; 16]) -> Self {
        Self {
            inverted: reply[1] & 0x01 != 0,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Control {
    pub(crate) cid: u16,
    pub(crate) divertable: bool,
    /// It can send the pointer's movement while held (raw XY).
    pub(crate) raw_xy: bool,
}

impl Control {
    /// 0x1B04 function 1: `[cid, task, flags, position, group, mask, more flags]`.
    pub(crate) fn from_reply(reply: &[u8; 16]) -> Self {
        Self {
            cid: u16::from_be_bytes([reply[0], reply[1]]),
            divertable: reply[4] & 0x20 != 0,
            raw_xy: reply[8] & 0x01 != 0,
        }
    }

    /// Whether Dashi may give it an action: divertable, and not left or right.
    pub(crate) fn settable(&self) -> bool {
        self.divertable && !PRIMARY_BUTTONS.contains(&self.cid)
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Hosts {
    pub(crate) count: u8,
    /// Counted from 0.
    pub(crate) current: u8,
    /// Per host: a computer paired there; None when the mouse doesn't say.
    pub(crate) paired: Vec<Option<bool>>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Battery {
    pub(crate) percent: Option<u8>,
    pub(crate) charging: bool,
}

impl Battery {
    /// 0x1004 function 1: `[percent, level flags, charging status]`.
    pub(crate) fn unified(reply: &[u8]) -> Self {
        let percent = reply.first().copied().filter(|p| (1..=100).contains(p));
        Self {
            percent,
            charging: matches!(reply.get(2), Some(1..=3)),
        }
    }

    /// 0x1000 function 0: `[percent, next level, status]`.
    pub(crate) fn legacy(reply: &[u8]) -> Self {
        let percent = reply.first().copied().filter(|p| (1..=100).contains(p));
        Self {
            percent,
            charging: matches!(reply.get(2), Some(1..=4)),
        }
    }

    pub(crate) fn json(&self) -> Value {
        json!({"percent": self.percent, "charging": self.charging})
    }
}

/// The printable ASCII of a device's name, nothing else.
pub(crate) fn printable(bytes: &[u8]) -> String {
    bytes
        .iter()
        .take_while(|b| **b != 0)
        .filter(|b| b.is_ascii_graphic() || **b == b' ')
        .map(|b| char::from(*b))
        .collect::<String>()
        .trim()
        .to_owned()
}
