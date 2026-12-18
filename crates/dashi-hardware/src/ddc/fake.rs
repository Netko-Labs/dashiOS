//! A fake monitor for a fake tree (`--sysfs-root`) and tests: it answers
//! from a recording in the lead's format (`CAPS (…)`, then one line per code:
//! `10 type=0 max=100 cur=80 …` or `E8 unsupported`), keeps what is set, and
//! logs every Set it is sent. On a fake tree, bus N's monitor is
//! `DIR/dashi-ddc/i2c-N.txt`; a bus without one never answers.

use std::collections::BTreeMap;
use std::io;
use std::sync::{Arc, Mutex};

use super::link::Link;
use super::packet::{
    CAPABILITIES, CAPABILITIES_REPLY, GET_VCP, GET_VCP_REPLY, SET_VCP, reply_frame, request_payload,
};

#[derive(Clone, Debug, Default)]
pub(crate) struct Recording {
    pub(crate) caps: String,
    /// Code → (max, value); a code absent or `None` is unsupported.
    pub(crate) values: BTreeMap<u8, Option<(u16, u16)>>,
}

fn field(line: &str, name: &str) -> Option<u16> {
    line.split_whitespace()
        .find_map(|word| word.strip_prefix(name))
        .and_then(|n| n.parse().ok())
}

pub(crate) fn parse_recording(text: &str) -> Recording {
    let mut recording = Recording::default();
    for line in text.lines() {
        if let Some(caps) = line.strip_prefix("CAPS ") {
            recording.caps = caps.trim().to_owned();
            continue;
        }
        let Some(code) = line
            .split_whitespace()
            .next()
            .and_then(|c| u8::from_str_radix(c, 16).ok())
        else {
            continue;
        };
        let value = match (field(line, "max="), field(line, "cur=")) {
            (Some(max), Some(cur)) => Some((max, cur)),
            _ => None,
        };
        recording.values.insert(code, value);
    }
    recording
}

/// The fake monitor's side of the bus.
pub(crate) struct FakeMonitor {
    recording: Recording,
    reply: Option<Vec<u8>>,
    /// Every Set it was sent: (code, value).
    pub(crate) sets: Arc<Mutex<Vec<(u8, u16)>>>,
    /// Answers nothing at all (a monitor without DDC/CI).
    pub(crate) silent: bool,
}

impl FakeMonitor {
    pub(crate) fn new(recording: Recording) -> Self {
        Self {
            recording,
            reply: None,
            sets: Arc::new(Mutex::new(Vec::new())),
            silent: false,
        }
    }

    fn answer(&mut self, payload: &[u8]) -> Option<Vec<u8>> {
        match payload {
            [GET_VCP, code] => Some(match self.recording.values.get(code).copied().flatten() {
                Some((max, value)) => {
                    let [mh, ml] = max.to_be_bytes();
                    let [vh, vl] = value.to_be_bytes();
                    reply_frame(&[GET_VCP_REPLY, 0, *code, 0, mh, ml, vh, vl])
                }
                None => reply_frame(&[GET_VCP_REPLY, 1, *code, 0, 0, 0, 0, 0]),
            }),
            [CAPABILITIES, high, low] => {
                let offset = usize::from(u16::from_be_bytes([*high, *low]));
                let bytes = self.recording.caps.as_bytes();
                let part = bytes.get(offset..).unwrap_or(&[]);
                let part = &part[..part.len().min(32)];
                let mut payload = vec![CAPABILITIES_REPLY, *high, *low];
                payload.extend_from_slice(part);
                Some(reply_frame(&payload))
            }
            [SET_VCP, code, high, low] => {
                let value = u16::from_be_bytes([*high, *low]);
                if let Some(Some((_, current))) = self.recording.values.get_mut(code) {
                    *current = value;
                }
                if let Ok(mut sets) = self.sets.lock() {
                    sets.push((*code, value));
                }
                None
            }
            _ => None,
        }
    }
}

impl Link for FakeMonitor {
    fn write(&mut self, frame: &[u8]) -> io::Result<()> {
        if self.silent {
            return Err(io::Error::from_raw_os_error(libc::ENXIO));
        }
        let payload = request_payload(frame)
            .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "a bad frame"))?
            .to_vec();
        self.reply = self.answer(&payload);
        Ok(())
    }

    fn read(&mut self, reply: &mut [u8]) -> io::Result<usize> {
        if self.silent {
            return Err(io::Error::from_raw_os_error(libc::ENXIO));
        }
        // Nothing asked: the null message, as a busy monitor sends.
        let frame = self.reply.take().unwrap_or_else(|| reply_frame(&[]));
        let n = frame.len().min(reply.len());
        reply[..n].copy_from_slice(&frame[..n]);
        Ok(n)
    }
}
