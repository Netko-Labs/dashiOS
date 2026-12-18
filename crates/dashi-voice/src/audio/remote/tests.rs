use std::io::Write;
use std::os::unix::net::UnixListener;

use super::*;
use crate::audio::to_s16le;

/// One frame as dashi-remote writes it.
fn frame(kind: u8, body: &[u8]) -> Vec<u8> {
    let mut out = vec![kind];
    out.extend((body.len() as u32).to_le_bytes());
    out.extend(body);
    out
}

/// A tone's samples: synthetic sound, never anyone's voice.
fn tone(count: usize) -> Vec<f32> {
    (0..count)
        .map(|n| (n as f32 * 440.0 * std::f32::consts::TAU / 16_000.0).sin() * 0.5)
        .collect()
}

fn began() -> Vec<u8> {
    frame(b'B', br#"{"rate":16000,"channels":1,"format":"s16le"}"#)
}

fn sound(samples: &[f32]) -> Vec<u8> {
    frame(b'S', &to_s16le(samples))
}

fn ended(why: &str) -> Vec<u8> {
    frame(b'E', format!(r#"{{"why":"{why}"}}"#).as_bytes())
}

/// A remote's microphone on one end of a pair, and the other end to write to.
fn pair() -> (Remote, UnixStream) {
    let (ours, theirs) = UnixStream::pair().expect("a pair");
    (Remote::on(ours).expect("a microphone"), theirs)
}

fn frames(microphone: &mut Remote, size: usize) -> Vec<Vec<f32>> {
    let mut out = Vec::new();
    let mut frame = vec![0.0; size];
    while microphone.read(&mut frame).expect("sound") {
        out.push(frame.clone());
    }
    out
}

#[test]
fn an_utterance_is_read_in_frames_and_its_last_is_made_up_with_silence() {
    let (mut microphone, mut remote) = pair();
    let samples = tone(320 * 4);
    remote.write_all(&began()).unwrap();
    for chunk in samples.chunks(320) {
        remote.write_all(&sound(chunk)).unwrap();
    }
    remote.write_all(&ended("released")).unwrap();
    // Anything after the end is the next utterance's, not this listen's.
    remote.write_all(&began()).unwrap();
    remote.write_all(&sound(&tone(320))).unwrap();
    let heard = frames(&mut microphone, 512);
    assert_eq!(
        heard.len(),
        3,
        "1280 samples are two frames of 512 and a part"
    );
    let flat: Vec<f32> = heard.concat();
    for (a, b) in samples.iter().zip(&flat) {
        assert!((a - b).abs() < 0.001);
    }
    assert!(flat[1280..].iter().all(|sample| *sample == 0.0));
    assert!(microphone.let_go(), "Siri let go ends it as a key-up does");
}

#[test]
fn sound_before_its_beginning_is_not_heard_and_a_lost_utterance_is_not_a_key_up() {
    let (mut microphone, mut remote) = pair();
    remote.write_all(&sound(&tone(512))).unwrap();
    remote.write_all(&began()).unwrap();
    remote.write_all(&sound(&tone(512))).unwrap();
    remote.write_all(&ended("lost")).unwrap();
    assert_eq!(frames(&mut microphone, 512).len(), 1);
    assert!(!microphone.let_go());
}

#[test]
fn closing_it_ends_a_read_that_waits() {
    let (mut microphone, remote) = pair();
    let close = microphone.closer();
    close();
    let mut frame = vec![0.0; 512];
    assert_eq!(microphone.read(&mut frame), Ok(false));
    drop(remote);
}

#[test]
fn a_connection_let_go_before_any_sound_says_whose_it_is() {
    let (mut microphone, remote) = pair();
    drop(remote);
    let mut frame = vec![0.0; 512];
    let error = microphone.read(&mut frame).unwrap_err();
    assert!(error.contains("signed in at the TV"), "{error}");
}

#[test]
fn a_frame_too_long_to_be_sound_is_refused() {
    let (mut microphone, mut remote) = pair();
    remote.write_all(&[b'S', 0xff, 0xff, 0xff, 0x7f]).unwrap();
    let mut frame = vec![0.0; 512];
    assert!(microphone.read(&mut frame).is_err());
}

#[test]
fn no_socket_is_a_sentence_and_a_socket_is_read() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("voice.sock");
    let error = open(&path).err().expect("no socket");
    assert_eq!(
        error,
        "The remote's microphone isn't here: no Siri Remote service is running."
    );
    let listener = UnixListener::bind(&path).unwrap();
    let mut microphone = open(&path).expect("a microphone");
    let (mut remote, _) = listener.accept().unwrap();
    remote.write_all(&began()).unwrap();
    remote.write_all(&sound(&tone(512))).unwrap();
    remote.write_all(&ended("finished")).unwrap();
    let mut frame = vec![0.0; 512];
    assert_eq!(microphone.read(&mut frame), Ok(true));
    assert_eq!(microphone.read(&mut frame), Ok(false));
    assert!(microphone.let_go());
}
