//! What a mouse says of its own accord, decoded: a diverted button pressed
//! or let go (the list of those held now, 0x1B04 event 0), the pointer's
//! movement while one of them is held (event 1), a receiver's connection
//! notice (0x41), the mouse waking or reconnecting (0x1D4B), the battery.
//! Only diverted buttons are reported at all: an ordinary click or the
//! pointer's movement never reaches this module.

use super::device::Mouse;
use super::features::Feature;
use super::report::{CONNECTION, Report};

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum Event {
    /// The diverted buttons held now (up to four).
    Held(Vec<u16>),
    /// Movement while a button with raw XY is held.
    Moved { dx: i16, dy: i16 },
    /// A receiver's device connected (online) or lost its link.
    Link { device: u8, online: bool },
    /// The mouse woke or reconnected and forgot what was set.
    Reconfigure,
    /// The battery's report: the status bytes.
    Battery { unified: bool, reply: [u8; 16] },
}

/// A receiver's connection notice, for any device index.
pub(crate) fn link(report: &Report) -> Option<Event> {
    (report.feature == CONNECTION).then(|| Event::Link {
        device: report.device,
        // Byte 4's bit 6: the link is not established.
        online: report.params[0] & 0x40 == 0,
    })
}

/// An event from `mouse`, decoded; None for anything Dashi doesn't follow.
pub(crate) fn decode(mouse: &Mouse, report: &Report) -> Option<Event> {
    if report.device != mouse.device || report.feature == 0 {
        return None;
    }
    let feature = mouse
        .features
        .iter()
        .find_map(|(feature, index)| (*index == report.feature).then_some(*feature))?;
    let p = &report.params;
    match (feature, report.function()) {
        (Feature::Controls, 0) => Some(Event::Held(
            p[..8]
                .as_chunks::<2>()
                .0
                .iter()
                .map(|pair| u16::from_be_bytes(*pair))
                .filter(|cid| *cid != 0)
                .collect(),
        )),
        (Feature::Controls, 1) => Some(Event::Moved {
            dx: i16::from_be_bytes([p[0], p[1]]),
            dy: i16::from_be_bytes([p[2], p[3]]),
        }),
        // Status 1: a reconnection, with the device's settings to send again.
        (Feature::WirelessStatus, 0) if p[0] == 1 => Some(Event::Reconfigure),
        (Feature::UnifiedBattery, 0) => Some(Event::Battery {
            unified: true,
            reply: *p,
        }),
        (Feature::Battery, 0) => Some(Event::Battery {
            unified: false,
            reply: *p,
        }),
        _ => None,
    }
}

/// What changed between the buttons held before and now: (control, pressed).
pub(crate) fn presses(before: &[u16], now: &[u16]) -> Vec<(u16, bool)> {
    let mut out: Vec<(u16, bool)> = before
        .iter()
        .filter(|cid| !now.contains(cid))
        .map(|cid| (*cid, false))
        .collect();
    out.extend(
        now.iter()
            .filter(|cid| !before.contains(cid))
            .map(|cid| (*cid, true)),
    );
    out
}
