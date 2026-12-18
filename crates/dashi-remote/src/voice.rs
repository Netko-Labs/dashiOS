//! The remote's voice (docs/tv/notes/remote.md, "Voice"; decisions.md D1731). While Siri is held the A2854 sends
//! report FA every 20 ms: two bytes nobody has read yet, a sequence number (little-endian, from 0 each hold), the
//! length of one Opus packet, the packet, and zeros to 99 bytes. A hold ends with reports of length 0.
//!
//! Each hold is one utterance, decoded to 16 kHz samples as it comes. A packet or two that never arrived is filled
//! with the decoder's guess; more in a row end the utterance, as does Siri let go, the end reports, or the remote
//! going. Nothing is kept past the utterance, and nothing of it is logged.

use crate::opus::Decoder;

/// The report that holds the voice (its Report Reference's ID).
pub(crate) const VOICE_REPORT: u8 = 0xFA;

/// The longest packet a 99-byte report has room for.
const LONGEST: usize = 94;
/// Lost packets filled with the decoder's guess; more in a row end the utterance.
const CONCEAL: u16 = 3;
/// An utterance begins only with one of its first packets: a hold's tail, after Siri was let go, starts nothing.
const FIRST: u16 = CONCEAL;

/// One report, read.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Report<'a> {
    Packet {
        sequence: u16,
        packet: &'a [u8],
    },
    /// The hold is over.
    End,
}

/// A report, if it is one: a length that fits, and nothing but zeros after the packet.
pub(crate) fn read(value: &[u8]) -> Option<Report<'_>> {
    let [_, _, low, high, length, rest @ ..] = value else {
        return None;
    };
    let length = usize::from(*length);
    if length == 0 {
        return Some(Report::End);
    }
    if length > LONGEST || rest.len() < length || rest[length..].iter().any(|byte| *byte != 0) {
        return None;
    }
    Some(Report::Packet {
        sequence: u16::from_le_bytes([*low, *high]),
        packet: &rest[..length],
    })
}

/// Why an utterance ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Why {
    /// Siri was let go.
    Released,
    /// The remote said the hold was over.
    Finished,
    /// Too many packets never came.
    Lost,
    /// The remote went.
    Gone,
    /// A packet could not be decoded.
    Broken,
}

impl Why {
    pub(crate) fn word(self) -> &'static str {
        match self {
            Self::Released => "released",
            Self::Finished => "finished",
            Self::Lost => "lost",
            Self::Gone => "gone",
            Self::Broken => "broken",
        }
    }
}

/// What an utterance tells whoever listens.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Said {
    Began,
    /// Samples at 16 kHz, one channel.
    Sound(Vec<i16>),
    Ended(Why),
}

struct Open {
    decoder: Decoder,
    /// The sequence number the next packet should have.
    next: u16,
}

/// One remote's voice: an utterance, or none.
#[derive(Default)]
pub(crate) struct Voice {
    open: Option<Open>,
}

impl Voice {
    /// What a report says. One that is no report is dropped: the sequence shows it was lost.
    pub(crate) fn report(&mut self, value: &[u8]) -> Vec<Said> {
        match read(value) {
            None => Vec::new(),
            Some(Report::End) => self.end(Why::Finished),
            Some(Report::Packet { sequence, packet }) => self.packet(sequence, packet),
        }
    }

    /// The utterance ends, if there is one.
    pub(crate) fn end(&mut self, why: Why) -> Vec<Said> {
        match self.open.take() {
            Some(_) => vec![Said::Ended(why)],
            None => Vec::new(),
        }
    }

    fn packet(&mut self, sequence: u16, packet: &[u8]) -> Vec<Said> {
        let mut said = Vec::new();
        // Back at the start while one is open: a new hold whose last one's end reports were lost.
        if sequence == 0 && self.open.is_some() {
            said.extend(self.end(Why::Finished));
        }
        if self.open.is_none() {
            if sequence > FIRST {
                return said;
            }
            let Some(decoder) = Decoder::new() else {
                return said;
            };
            said.push(Said::Began);
            self.open = Some(Open {
                decoder,
                next: sequence,
            });
        }
        let Some(open) = self.open.as_mut() else {
            return said;
        };
        let missing = sequence.wrapping_sub(open.next);
        // One already heard, come again (a wrapped difference that large is a step back).
        if missing >= 0x8000 {
            return said;
        }
        if missing > CONCEAL {
            said.extend(self.end(Why::Lost));
            return said;
        }
        for _ in 0..missing {
            if let Some(guess) = open.decoder.decode(None) {
                said.push(Said::Sound(guess));
            }
        }
        match open.decoder.decode(Some(packet)) {
            Some(samples) => said.push(Said::Sound(samples)),
            None => {
                said.extend(self.end(Why::Broken));
                return said;
            }
        }
        open.next = sequence.wrapping_add(1);
        said
    }
}

#[cfg(test)]
mod tests;
