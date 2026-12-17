//! What touch is for, as the session in front asks: a line on a socket, `pointer` or `steps`, that holds for as long
//! as its connection does. With nobody asking strokes are arrows, which is what the login screen takes. Any program
//! here may ask: it moves nothing and hears nothing.

use std::collections::BTreeMap;
use std::io::{self, BufRead, BufReader, Read};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::Sender;

use crate::Event;

/// What touch is for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub(crate) enum Use {
    /// Nothing: only the buttons work.
    Nothing,
    /// A trackpad, and the center button its click.
    Pointer,
    /// Strokes are arrows; the center button is Enter.
    #[default]
    Steps,
}

/// The longest word and its newline.
const LINE: u64 = 16;
/// More connections than this are turned away: one session asks, and a second while users change.
const MOST: usize = 16;
static OPEN: AtomicUsize = AtomicUsize::new(0);

/// A connection asked for something, or for nothing any more.
#[derive(Debug)]
pub(crate) struct Ask {
    pub(crate) who: usize,
    pub(crate) wants: Option<Use>,
}

/// Who asks now; the last one to connect has its way.
#[derive(Debug, Default)]
pub(crate) struct Asked(BTreeMap<usize, Use>);

impl Asked {
    pub(crate) fn hear(&mut self, ask: &Ask) -> Use {
        match ask.wants {
            Some(wants) => self.0.insert(ask.who, wants),
            None => self.0.remove(&ask.who),
        };
        self.0.values().next_back().copied().unwrap_or_default()
    }
}

pub(crate) fn listen(path: &Path, events: Sender<Event>) -> io::Result<()> {
    // One left by a service that was killed.
    match std::fs::remove_file(path) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error),
        _ => {}
    }
    let listener = UnixListener::bind(path)?;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o666))?;
    std::thread::spawn(move || {
        for (who, stream) in listener.incoming().flatten().enumerate() {
            if OPEN.fetch_add(1, Ordering::Relaxed) >= MOST {
                OPEN.fetch_sub(1, Ordering::Relaxed);
                continue;
            }
            let events = events.clone();
            std::thread::spawn(move || {
                read(stream, who, &events);
                OPEN.fetch_sub(1, Ordering::Relaxed);
            });
        }
    });
    Ok(())
}

/// Every line of a connection, until it ends or says something that is no use of touch.
fn read(stream: UnixStream, who: usize, events: &Sender<Event>) {
    let mut lines = BufReader::new(stream);
    loop {
        let mut line = String::new();
        let wants = match (&mut lines).take(LINE).read_line(&mut line) {
            Ok(_) => word(&line),
            Err(_) => None,
        };
        let ended = wants.is_none();
        if events.send(Event::Asked(Ask { who, wants })).is_err() || ended {
            return;
        }
    }
}

fn word(line: &str) -> Option<Use> {
    match line {
        "pointer\n" => Some(Use::Pointer),
        "steps\n" => Some(Use::Steps),
        "nothing\n" => Some(Use::Nothing),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use std::io::Write;
    use std::sync::mpsc::{Receiver, channel};

    use super::*;

    fn next(events: &Receiver<Event>) -> Option<Use> {
        match events.recv().expect("an event") {
            Event::Asked(ask) => ask.wants,
            Event::Heard(_) => panic!("nothing else is heard here"),
        }
    }

    #[test]
    fn the_last_to_connect_has_its_way_until_it_goes() {
        let mut asked = Asked::default();
        let mut hear = |who, wants| asked.hear(&Ask { who, wants });
        assert_eq!(hear(0, Some(Use::Pointer)), Use::Pointer);
        assert_eq!(hear(1, Some(Use::Steps)), Use::Steps);
        assert_eq!(hear(0, Some(Use::Pointer)), Use::Steps);
        assert_eq!(hear(1, None), Use::Pointer);
        assert_eq!(hear(0, None), Use::Steps, "nobody asks");
    }

    #[test]
    fn a_connection_asks_and_its_end_takes_it_back() {
        let (ours, mut theirs) = UnixStream::pair().expect("a socket pair");
        let (sender, events) = channel();
        std::thread::spawn(move || read(ours, 0, &sender));
        theirs.write_all(b"pointer\nsteps\n").expect("written");
        assert_eq!(next(&events), Some(Use::Pointer));
        assert_eq!(next(&events), Some(Use::Steps));
        drop(theirs);
        assert_eq!(next(&events), None);
    }

    #[test]
    fn a_word_it_does_not_know_ends_it() {
        assert_eq!(word("pointer"), None);
        assert_eq!(word("a line longer than"), None);
        assert_eq!(word(""), None);
    }
}
