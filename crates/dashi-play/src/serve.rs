//! `dashi-play serve`: the app's requests in, events out, one film at a time. One thread decides (this one); the
//! others (the app's lines, the embed's host, GStreamer's frames) only tell it what happened. It ends when the app
//! says stop or closes its end, so a film never outlives the app that showed it.

use std::{
    io::{BufRead, Write},
    path::Path,
    process::ExitCode,
    sync::{
        Arc,
        mpsc::{self, RecvTimeoutError},
    },
    time::{Duration, Instant},
};

use crate::{
    link::{Heard, Link},
    player::{Note, Player},
    protocol::{Event, PlayState, Request, VERSION, parse_request},
};

/// How long the deciding thread waits for a note before it looks at GStreamer's messages.
const TURN: Duration = Duration::from_millis(40);
/// How often it says where the film is.
const TICK: Duration = Duration::from_millis(500);

/// One event, one line. False when the app no longer reads.
fn say(event: &Event) -> bool {
    let Ok(line) = serde_json::to_string(event) else {
        return true;
    };
    let mut out = std::io::stdout().lock();
    writeln!(out, "{line}").and_then(|()| out.flush()).is_ok()
}

fn say_all(events: &[Event]) -> bool {
    events.iter().all(say)
}

struct Serving {
    link: Arc<Link>,
    notes: mpsc::Sender<Note>,
    player: Option<Player>,
    /// Which film this is: a note about the one before is not this one's.
    film: u64,
    ticked: Instant,
}

impl Serving {
    fn open(&mut self, path: &str, at: f64, paused: bool) -> bool {
        // The film before ends first: one decoder at a time.
        self.player = None;
        self.film += 1;
        if !say(&Event::State {
            state: PlayState::Loading,
        }) {
            return false;
        }
        match Player::open(path, at, paused, self.film, &self.link, &self.notes) {
            Ok(player) => {
                self.player = Some(player);
                true
            }
            Err((kind, words)) => say_all(&[
                Event::Error { kind, words },
                Event::State {
                    state: PlayState::Stopped,
                },
            ]),
        }
    }

    /// What a note asks. False ends the serving.
    fn note(&mut self, note: Note) -> bool {
        match note {
            Note::Closed | Note::Request(Request::Stop) => false,
            Note::Refused(why) => {
                eprintln!("dashi-play: {why}");
                true
            }
            Note::Request(Request::Open { path, at, paused }) => self.open(&path, at, paused),
            Note::Request(request) => self
                .player
                .as_mut()
                .is_none_or(|player| say_all(&player.asked(&request))),
            Note::Picture {
                film,
                width,
                height,
            } => match self.player.as_mut().filter(|_| film == self.film) {
                Some(player) => say_all(&player.picture(width, height)),
                None => true,
            },
            Note::Box => self
                .player
                .as_mut()
                .is_none_or(|player| say_all(&player.refit())),
        }
    }

    /// GStreamer's messages since the last look. False when the app no longer reads.
    fn messages(&mut self) -> bool {
        let Some(bus) = self.player.as_ref().and_then(Player::bus) else {
            return true;
        };
        while let Some(message) = bus.pop() {
            let Some(player) = self.player.as_mut() else {
                break;
            };
            match player.heard(&message) {
                Ok(events) => {
                    if !say_all(&events) {
                        return false;
                    }
                }
                Err(event) => {
                    self.player = None;
                    return say_all(&[
                        event,
                        Event::State {
                            state: PlayState::Stopped,
                        },
                    ]);
                }
            }
        }
        true
    }

    fn tick(&mut self) -> bool {
        if self.ticked.elapsed() < TICK {
            return true;
        }
        self.ticked = Instant::now();
        match self.player.as_mut().filter(|player| player.ticking()) {
            Some(player) => say(&player.place()),
            None => true,
        }
    }
}

pub(crate) fn serve(embed: &Path) -> ExitCode {
    let (notes, heard) = mpsc::channel();
    let link = match Link::listen(embed, notes.clone(), |Heard::Box| Note::Box) {
        Ok(link) => link,
        Err(error) => {
            eprintln!("dashi-play: {error}");
            return ExitCode::FAILURE;
        }
    };
    let lines = notes.clone();
    let reader = std::thread::Builder::new()
        .name("requests".into())
        .spawn(move || {
            for line in std::io::stdin().lock().lines().map_while(Result::ok) {
                let note = match parse_request(&line) {
                    Ok(request) => Note::Request(request),
                    Err(why) => Note::Refused(why),
                };
                if lines.send(note).is_err() {
                    return;
                }
            }
            let _ = lines.send(Note::Closed);
        });
    if reader.is_err() || !say(&Event::Ready { version: VERSION }) {
        let _ = std::fs::remove_file(embed);
        return ExitCode::FAILURE;
    }
    let mut serving = Serving {
        link,
        notes,
        player: None,
        film: 0,
        ticked: Instant::now(),
    };
    loop {
        let noted = match heard.recv_timeout(TURN) {
            Ok(note) => serving.note(note),
            Err(RecvTimeoutError::Timeout) => true,
            Err(RecvTimeoutError::Disconnected) => false,
        };
        if !(noted && serving.messages() && serving.tick()) {
            break;
        }
    }
    serving.player = None;
    let _ = std::fs::remove_file(embed);
    ExitCode::SUCCESS
}
