//! DDC/CI frames (VESA DDC/CI 1.1, MCCS 2.2): what the host writes to the
//! monitor at I²C address 0x37 and what it reads back. Written from the
//! protocol, not from ddcutil (GPL). Only three requests exist here, by
//! construction: Get VCP Feature (0x01), Set VCP Feature (0x03) for a
//! [`Control`] on the allowlist, and Capabilities (0xF3). There is no way to
//! build Save Current Settings (0x0C) or a Set of any other code.

use super::controls::Control;

/// The monitor's I²C address for DDC/CI.
pub(crate) const MONITOR_ADDRESS: u16 = 0x37;
/// The host's address in the checksum of what it writes (0x37 << 1).
const DESTINATION: u8 = 0x6E;
/// The virtual host address a reply's checksum starts from.
const REPLY_SEED: u8 = 0x50;
/// The source address byte the host writes (0x51).
const SOURCE: u8 = 0x51;

pub(crate) const GET_VCP: u8 = 0x01;
pub(crate) const GET_VCP_REPLY: u8 = 0x02;
pub(crate) const SET_VCP: u8 = 0x03;
pub(crate) const CAPABILITIES: u8 = 0xF3;
pub(crate) const CAPABILITIES_REPLY: u8 = 0xE3;

/// The longest reply read: a capabilities fragment (32 bytes of text) and its framing.
pub(crate) const REPLY_LEN: usize = 39;
/// A Get VCP reply's length with its framing.
pub(crate) const VCP_REPLY_LEN: usize = 11;

/// A request the host may send. Nothing else can be framed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Request {
    /// Read a VCP code (any code: reading changes nothing).
    Get(u8),
    /// Write a control on the allowlist.
    Set(Control, u16),
    /// The capabilities string from this byte offset.
    Capabilities(u16),
}

impl Request {
    fn payload(self) -> Vec<u8> {
        match self {
            Request::Get(code) => vec![GET_VCP, code],
            Request::Set(control, value) => {
                let [high, low] = value.to_be_bytes();
                vec![SET_VCP, control.code(), high, low]
            }
            Request::Capabilities(offset) => {
                let [high, low] = offset.to_be_bytes();
                vec![CAPABILITIES, high, low]
            }
        }
    }

    /// The bytes written to the bus: source, length, payload, checksum.
    pub(crate) fn frame(self) -> Vec<u8> {
        let payload = self.payload();
        let mut frame = Vec::with_capacity(payload.len() + 3);
        frame.push(SOURCE);
        frame.push(0x80 | payload.len() as u8);
        frame.extend_from_slice(&payload);
        let sum = xor(DESTINATION, &frame);
        frame.push(sum);
        frame
    }

    /// How long the monitor may take before the reply can be read (or the
    /// next request sent), in milliseconds: MCCS's 40 ms for Get VCP, 50 ms
    /// for Set VCP and Capabilities.
    pub(crate) fn wait_ms(self) -> u64 {
        match self {
            Request::Get(_) => 40,
            Request::Set(..) | Request::Capabilities(_) => 50,
        }
    }
}

fn xor(seed: u8, bytes: &[u8]) -> u8 {
    bytes.iter().fold(seed, |sum, byte| sum ^ byte)
}

/// What a reply said, or why it can't be used.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Reply {
    /// A Get VCP answer: the code's maximum and current value.
    Vcp { code: u8, max: u16, value: u16 },
    /// The monitor doesn't support that code.
    Unsupported(u8),
    /// A capabilities fragment at `offset`; empty at the end.
    Capabilities { offset: u16, text: Vec<u8> },
    /// The null message: the monitor is busy, ask again.
    Busy,
}

/// Why a reply was refused.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum BadReply {
    Short,
    Checksum,
    Unexpected,
}

/// Parse what was read: `0x6E`, `0x80 | length`, the payload, the checksum
/// (0x50 xor every byte before it).
pub(crate) fn parse(bytes: &[u8]) -> Result<Reply, BadReply> {
    if bytes.len() < 3 {
        return Err(BadReply::Short);
    }
    let length = usize::from(bytes[1] & 0x7F);
    if bytes.len() < length + 3 {
        return Err(BadReply::Short);
    }
    if xor(REPLY_SEED, &bytes[..length + 2]) != bytes[length + 2] {
        return Err(BadReply::Checksum);
    }
    let payload = &bytes[2..length + 2];
    match payload {
        [] => Ok(Reply::Busy),
        [
            GET_VCP_REPLY,
            0,
            code,
            _kind,
            max_h,
            max_l,
            value_h,
            value_l,
        ] => Ok(Reply::Vcp {
            code: *code,
            max: u16::from_be_bytes([*max_h, *max_l]),
            value: u16::from_be_bytes([*value_h, *value_l]),
        }),
        [GET_VCP_REPLY, _, code, ..] => Ok(Reply::Unsupported(*code)),
        [CAPABILITIES_REPLY, high, low, text @ ..] => Ok(Reply::Capabilities {
            offset: u16::from_be_bytes([*high, *low]),
            text: text.to_vec(),
        }),
        _ => Err(BadReply::Unexpected),
    }
}

/// Whether a frame the host is about to write is one this module may send:
/// a Get, a Capabilities request, or a Set of a code on the allowlist.
/// Checked again at the bus, whatever built the frame.
pub(crate) fn allowed_frame(frame: &[u8]) -> bool {
    match frame {
        [SOURCE, _, GET_VCP, _, _] | [SOURCE, _, CAPABILITIES, _, _, _] => true,
        [SOURCE, _, SET_VCP, code, _, _, _] => {
            Control::from_code(*code).is_some() && !super::controls::forbidden(*code)
        }
        _ => false,
    }
}

/// A reply as the monitor would frame it (the fake monitor, tests).
pub(crate) fn reply_frame(payload: &[u8]) -> Vec<u8> {
    let mut frame = vec![DESTINATION, 0x80 | payload.len() as u8];
    frame.extend_from_slice(payload);
    let sum = xor(REPLY_SEED, &frame);
    frame.push(sum);
    frame
}

/// The payload of a host frame, when its framing and checksum hold (the fake monitor).
pub(crate) fn request_payload(frame: &[u8]) -> Option<&[u8]> {
    let (&sum, body) = frame.split_last()?;
    if body.len() < 2 || body[0] != SOURCE || xor(DESTINATION, body) != sum {
        return None;
    }
    let length = usize::from(body[1] & 0x7F);
    (body.len() == length + 2).then(|| &body[2..])
}
