use std::io::Read;
use std::sync::Mutex;

use super::*;
use crate::voice::Why;

/// A listener's end, kept to be read.
#[derive(Clone, Default)]
struct Kept(Arc<Mutex<Vec<u8>>>);

impl Write for Kept {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.0.lock().expect("kept").extend(bytes);
        Ok(bytes.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

struct Deaf;

impl Write for Deaf {
    fn write(&mut self, _: &[u8]) -> io::Result<usize> {
        Err(io::ErrorKind::TimedOut.into())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

/// The frames in bytes, as kinds and bodies.
fn frames(mut bytes: &[u8]) -> Vec<(char, Vec<u8>)> {
    let mut out = Vec::new();
    while let [kind, a, b, c, d, rest @ ..] = bytes {
        let length = u32::from_le_bytes([*a, *b, *c, *d]) as usize;
        out.push((char::from(*kind), rest[..length].to_vec()));
        bytes = &rest[length..];
    }
    assert!(bytes.is_empty(), "nothing left over");
    out
}

fn kinds(bytes: &[u8]) -> String {
    frames(bytes).iter().map(|(kind, _)| *kind).collect()
}

const ME: u32 = 1000;
const OTHER: u32 = 1001;

#[test]
fn each_frame_is_a_kind_a_length_and_its_bytes() {
    assert_eq!(
        frame(&Said::Began),
        [b"B".as_slice(), &(BEGAN.len() as u32).to_le_bytes(), BEGAN].concat()
    );
    assert_eq!(
        frame(&Said::Sound(vec![1, -2])),
        [b'S', 4, 0, 0, 0, 1, 0, 0xfe, 0xff]
    );
    let ended = frames(&frame(&Said::Ended(Why::Released)));
    assert_eq!(ended, [('E', br#"{"why":"released"}"#.to_vec())]);
}

#[test]
fn a_listener_hears_an_utterance_and_one_that_comes_late_hears_it_from_its_beginning() {
    let mut room = Room::default();
    let early = Kept::default();
    assert!(room.join(ME, Box::new(early.clone())));
    room.say(&Said::Began, || Some(ME));
    room.say(&Said::Sound(vec![1; 320]), || None);
    let late = Kept::default();
    assert!(room.join(ME, Box::new(late.clone())));
    room.say(&Said::Sound(vec![2; 320]), || None);
    room.say(&Said::Ended(Why::Finished), || None);
    let early = early.0.lock().expect("kept").clone();
    let late = late.0.lock().expect("kept").clone();
    assert_eq!(kinds(&early), "BSSE");
    assert_eq!(early, late, "the late one missed nothing");
    // Once it ended nothing of it is kept: a listener now hears nothing until the next.
    let after = Kept::default();
    room.join(ME, Box::new(after.clone()));
    assert!(after.0.lock().expect("kept").is_empty());
    assert!(room.replay.is_empty());
}

#[test]
fn a_listener_that_cannot_be_written_to_goes_and_so_does_one_of_another_user_at_a_new_utterance() {
    let mut room = Room::default();
    room.join(ME, Box::new(Deaf));
    let other = Kept::default();
    room.join(OTHER, Box::new(other.clone()));
    let mine = Kept::default();
    room.join(ME, Box::new(mine.clone()));
    room.say(&Said::Began, || Some(ME));
    room.say(&Said::Sound(vec![0; 4]), || None);
    assert_eq!(room.ears.len(), 1, "the deaf one and the other user's went");
    assert!(other.0.lock().expect("kept").is_empty());
    assert_eq!(kinds(&mine.0.lock().expect("kept")), "BS");
    // Nobody at the TV (logind did not say): nobody hears.
    room.say(&Said::Ended(Why::Finished), || None);
    room.say(&Said::Began, || None);
    assert!(room.ears.is_empty());
}

#[test]
fn listeners_are_few_and_the_replay_is_held_to_a_minute() {
    let mut room = Room::default();
    for _ in 0..MOST {
        assert!(room.join(ME, Box::new(Kept::default())));
    }
    assert!(!room.join(ME, Box::new(Kept::default())));
    room.say(&Said::Began, || Some(ME));
    for _ in 0..3001 {
        room.say(&Said::Sound(vec![0; 320]), || None);
    }
    assert!(room.replay.len() <= REPLAY);
}

#[test]
fn the_kernel_says_who_is_at_the_other_end() {
    let (ours, mut theirs) = UnixStream::pair().expect("a pair");
    // SAFETY: getuid has no preconditions.
    let me = unsafe { libc::getuid() };
    assert_eq!(peer(&ours), Some(me));
    drop(ours);
    let mut nothing = Vec::new();
    assert_eq!(theirs.read_to_end(&mut nothing).expect("read"), 0);
}
