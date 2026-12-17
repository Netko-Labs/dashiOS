//! The wire, byte by byte: frames as the DDC/CI spec writes them, and
//! nothing but Gets, capabilities and allowlisted Sets ever sent.

use super::controls::{Control, forbidden};
use super::fake::{FakeMonitor, parse_recording};
use super::link::send;
use super::packet::{Reply, Request, SET_VCP, allowed_frame, parse, reply_frame};

#[test]
fn only_gets_capabilities_and_allowlisted_sets_reach_a_bus() {
    for control in Control::ALL {
        for value in [0, 1, 100, u16::MAX] {
            let frame = Request::Set(control, value).frame();
            assert!(allowed_frame(&frame) && !forbidden(frame[3]));
        }
    }
    let raw = |payload: &[u8]| {
        let mut frame = vec![0x51, 0x80 | payload.len() as u8];
        frame.extend_from_slice(payload);
        let sum = frame.iter().fold(0x6E, |s, b| s ^ b);
        frame.push(sum);
        frame
    };
    let mut fake = FakeMonitor::new(parse_recording("10 type=0 max=100 cur=50"));
    for code in (0u8..=0xFF).filter(|code| Control::from_code(*code).is_none()) {
        let frame = raw(&[SET_VCP, code, 0, 1]);
        assert!(!allowed_frame(&frame), "{code:02X}");
        assert!(send(&mut fake, &frame).is_err());
    }
    for code in [0x04, 0x05, 0x06, 0x08, 0xD6, 0xE0, 0xFF] {
        assert!(forbidden(code));
    }
    // Save Current Settings (command 0x0C), and any other command.
    for opcode in [0x0C, 0x07, 0xE3, 0xF1] {
        assert!(!allowed_frame(&raw(&[opcode])));
    }
    assert!(fake.sets.lock().expect("test: log").is_empty());
}

#[test]
fn frames_and_replies_match_the_spec() {
    assert_eq!(
        Request::Get(0x10).frame(),
        vec![0x51, 0x82, 0x01, 0x10, 0xAC]
    );
    assert_eq!(
        Request::Set(Control::Brightness, 0x32).frame(),
        vec![
            0x51,
            0x84,
            0x03,
            0x10,
            0x00,
            0x32,
            0x6E ^ 0x51 ^ 0x84 ^ 0x03 ^ 0x10 ^ 0x32
        ]
    );
    let reply = reply_frame(&[0x02, 0, 0x10, 0, 0, 100, 0, 80]);
    assert_eq!(
        parse(&reply),
        Ok(Reply::Vcp {
            code: 0x10,
            max: 100,
            value: 80
        })
    );
    let mut broken = reply.clone();
    broken[9] ^= 1;
    assert!(parse(&broken).is_err());
    assert_eq!(parse(&reply_frame(&[])), Ok(Reply::Busy));
    assert_eq!(
        parse(&reply_frame(&[0x02, 1, 0x8D, 0, 0, 0, 0, 0])),
        Ok(Reply::Unsupported(0x8D))
    );
}
