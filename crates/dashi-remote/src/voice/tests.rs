use super::*;
use crate::opus::{FRAME, encode};

/// A report as the remote sends it: two bytes, the sequence, the length, the packet and zeros to 99 bytes.
fn report(sequence: u16, packet: &[u8]) -> Vec<u8> {
    let mut value = vec![0x0c, 0x5c];
    value.extend(sequence.to_le_bytes());
    value.push(u8::try_from(packet.len()).expect("a short packet"));
    value.extend(packet);
    value.resize(99, 0);
    value
}

fn end() -> Vec<u8> {
    let mut value = vec![0; 99];
    value[4] = 0;
    value
}

/// What was said, with each sound as its length.
fn shape(said: &[Said]) -> Vec<String> {
    said.iter()
        .map(|each| match each {
            Said::Began => "began".to_owned(),
            Said::Sound(samples) => format!("sound {}", samples.len()),
            Said::Ended(why) => format!("ended {}", why.word()),
        })
        .collect()
}

#[test]
fn a_report_is_read_only_when_its_length_fits_and_the_rest_is_zeros() {
    let packet = [0xb8, 1, 2, 3];
    assert_eq!(
        read(&report(7, &packet)),
        Some(Report::Packet {
            sequence: 7,
            packet: &packet
        })
    );
    assert_eq!(read(&end()), Some(Report::End));
    assert_eq!(read(&[0, 0, 0, 0]), None, "too short to hold a length");
    let mut long = report(1, &packet);
    long[4] = 95;
    assert_eq!(read(&long), None, "longer than a report has room for");
    let mut past = report(1, &packet);
    past[4] = 3;
    assert_eq!(
        read(&past),
        None,
        "a byte that is not zero after the packet"
    );
    let mut short = report(1, &packet);
    short.truncate(7);
    assert_eq!(read(&short), None, "a packet longer than what came");
    // The sequence is little-endian.
    assert!(matches!(
        read(&report(0x0102, &packet)),
        Some(Report::Packet {
            sequence: 0x0102,
            ..
        })
    ));
}

#[test]
fn a_hold_is_an_utterance_of_twenty_ms_packets_ended_by_its_end_reports() {
    let packets = encode::tone(3);
    let mut voice = Voice::default();
    let mut said = Vec::new();
    for (n, packet) in packets.iter().enumerate() {
        said.extend(voice.report(&report(n as u16, packet)));
    }
    said.extend(voice.report(&end()));
    said.extend(voice.report(&end()));
    let sound = format!("sound {FRAME}");
    assert_eq!(
        shape(&said),
        ["began", &sound, &sound, &sound, "ended finished"]
    );
}

#[test]
fn a_packet_or_two_lost_is_guessed_at_and_more_end_the_utterance() {
    let packets = encode::tone(10);
    let mut voice = Voice::default();
    assert_eq!(shape(&voice.report(&report(0, &packets[0]))).len(), 2);
    // 1 and 2 never came: two guesses, then 3.
    assert_eq!(shape(&voice.report(&report(3, &packets[3]))).len(), 3);
    // The same one again is dropped.
    assert!(voice.report(&report(3, &packets[3])).is_empty());
    // Four lost in a row: the utterance ends.
    assert_eq!(
        shape(&voice.report(&report(8, &packets[8]))),
        ["ended lost"]
    );
    // And the rest of that hold starts nothing.
    assert!(voice.report(&report(9, &packets[9])).is_empty());
}

#[test]
fn an_utterance_begins_only_near_its_start_so_a_tail_after_letting_go_starts_none() {
    let packets = encode::tone(6);
    let mut voice = Voice::default();
    assert_eq!(
        shape(&voice.report(&report(2, &packets[2])))[0],
        "began",
        "its first packets were lost"
    );
    assert_eq!(shape(&voice.end(Why::Released)), ["ended released"]);
    assert!(voice.report(&report(5, &packets[5])).is_empty(), "the tail");
    assert!(voice.end(Why::Gone).is_empty(), "nothing is open");
    // A new hold that comes before the last one's end reports ends that one first.
    voice.report(&report(0, &packets[0]));
    assert_eq!(
        shape(&voice.report(&report(0, &packets[1])))[..2],
        ["ended finished", "began"]
    );
}

#[test]
fn the_sequence_wraps() {
    let packets = encode::tone(3);
    let mut voice = Voice::default();
    voice.report(&report(0, &packets[0]));
    voice.open.as_mut().expect("open").next = u16::MAX;
    assert_eq!(
        shape(&voice.report(&report(u16::MAX, &packets[1]))).len(),
        1
    );
    assert_eq!(
        shape(&voice.report(&report(0, &packets[2])))[0],
        "ended finished",
        "0 is a new hold"
    );
    voice.open.as_mut().expect("open").next = u16::MAX;
    assert_eq!(
        shape(&voice.report(&report(1, &packets[2]))).len(),
        3,
        "65535 and 0 were lost"
    );
}

#[test]
fn a_packet_that_does_not_decode_ends_the_utterance() {
    let mut voice = Voice::default();
    voice.report(&report(0, &encode::tone(1)[0]));
    // A code-3 packet that says it holds 63 frames, which 94 bytes can't.
    assert_eq!(
        shape(&voice.report(&report(1, &[0xbb, 0x3f]))),
        ["ended broken"]
    );
}
