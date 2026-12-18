//! dashi-remote: a paired Siri Remote as a keyboard and a trackpad (docs/tv/design.md, "The remote"). A system
//! service, so the remote works in the login screen and across sessions.
//!
//! It never says which keys were pressed or where a thumb went, in its log or anywhere else: passwords are chosen
//! with them.

mod acquired;
mod asked;
mod bluez;
mod buttons;
mod glide;
mod hands;
mod keyboard;
mod listeners;
mod opus;
mod pad;
mod steps;
mod touch;
mod uinput;
mod voice;

use std::collections::HashMap;
use std::io;
use std::path::PathBuf;
use std::process::ExitCode;
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, channel};

use zbus::blocking::Connection;

use asked::{Ask, Asked};
use bluez::{Heard, Says, Signal};
use buttons::{Buttons, SIRI};
use hands::Hands;
use listeners::Listeners;
use voice::{Voice, Why};

type Failure = Box<dyn std::error::Error>;

/// What the service waits for.
#[derive(Debug)]
pub(crate) enum Event {
    Heard(Heard),
    Asked(Ask),
}

/// The socket in the service's own folder (`RuntimeDirectory=`); none when it is run by hand without one.
const SOCKET: &str = "touch.sock";

/// A remote being read.
struct Remote {
    buttons: Buttons,
    voice: Voice,
    /// The characteristics its reports come from.
    reports: Vec<(String, Says)>,
}

/// The remotes being read, by device.
#[derive(Default)]
struct Remotes(HashMap<String, Remote>);

impl Remotes {
    /// Read every remote that is ready and not read yet.
    fn look(&mut self, connection: &Connection, signals: &Sender<Event>) -> zbus::Result<()> {
        let objects = bluez::objects(connection)?;
        for device in bluez::remotes(&objects) {
            if self.0.contains_key(&device) {
                continue;
            }
            // One that goes while it is asked is found again when it comes back.
            match bluez::subscribe(connection, &objects, &device, signals) {
                Ok(reports) if reports.iter().any(|(_, says)| *says == Says::Buttons) => {
                    println!("a remote is ready");
                    let (buttons, voice) = (Buttons::default(), Voice::default());
                    let remote = Remote {
                        buttons,
                        voice,
                        reports,
                    };
                    self.0.insert(device, remote);
                }
                Ok(_) => eprintln!("a remote has no button reports"),
                Err(error) => eprintln!("a remote did not answer: {error}"),
            }
        }
        Ok(())
    }

    fn from(&mut self, path: &str) -> Option<(&mut Remote, Says)> {
        self.0.values_mut().find_map(|remote| {
            let says = remote.reports.iter().find(|(report, _)| report == path)?.1;
            Some((remote, says))
        })
    }

    /// Stop reading the remotes `gone` picks, letting go of what they held and ending what they said.
    fn drop_where(
        &mut self,
        hands: &mut Hands,
        listeners: Option<&Listeners>,
        gone: impl Fn(&str) -> bool,
    ) -> io::Result<()> {
        let mut released = Vec::new();
        let mut ended = Vec::new();
        let mut went = false;
        self.0.retain(|device, remote| {
            let goes = gone(device);
            if goes {
                println!("a remote went");
                went = true;
                released.extend(remote.buttons.release());
                ended.extend(remote.voice.end(Why::Gone));
            }
            !goes
        });
        if !went {
            return Ok(());
        }
        if let Some(listeners) = listeners {
            listeners.say(&ended);
        }
        hands.press(&released)?;
        hands.lift()
    }
}

/// The service at work: what it reads, and what it does with it.
struct Service<'a> {
    connection: &'a Connection,
    hands: Hands,
    remotes: Remotes,
    owner: Option<String>,
    asked: Asked,
    /// Where the voice's own socket sends its reports (bluez::subscribe).
    signals: Sender<Event>,
    /// Who hears the voice; none when the service is run by hand without its folder.
    listeners: Option<Listeners>,
}

impl Service<'_> {
    fn look(&mut self) {
        // BlueZ may not be up yet; it says when it is.
        if let Err(error) = self.remotes.look(self.connection, &self.signals) {
            eprintln!("BlueZ did not answer: {error}");
        }
    }

    fn report(&mut self, path: &str, value: &[u8]) -> io::Result<()> {
        let Some((remote, says)) = self.remotes.from(path) else {
            return Ok(());
        };
        match says {
            Says::Buttons => {
                let presses = remote.buttons.report(value);
                // Siri let go ends what it was saying, whether or not its end reports come.
                if presses.iter().any(|press| press.key == SIRI && !press.down) {
                    let said = remote.voice.end(Why::Released);
                    tell(self.listeners.as_ref(), &said);
                }
                self.hands.press(&presses)
            }
            Says::Voice => {
                let said = remote.voice.report(value);
                tell(self.listeners.as_ref(), &said);
                Ok(())
            }
            Says::Touch => match touch::touches(value) {
                Some(touches) => self.hands.touch(&touches),
                None => Ok(()),
            },
        }
    }

    fn heard(&mut self, heard: Heard) -> Result<(), Failure> {
        if !heard.is_true(self.owner.as_deref()) {
            return Ok(());
        }
        match heard.signal {
            Signal::Value { path, value } | Signal::Acquired { path, value } => {
                self.report(&path, &value)?;
            }
            Signal::Gone { path } => {
                let listeners = self.listeners.as_ref();
                self.remotes
                    .drop_where(&mut self.hands, listeners, |device| device == path)?;
            }
            Signal::Restarted => {
                let listeners = self.listeners.as_ref();
                self.remotes
                    .drop_where(&mut self.hands, listeners, |_| true)?;
                self.owner = bluez::owner(self.connection);
            }
            Signal::Look => self.look(),
            Signal::Closed => return Err("the system bus closed".into()),
        }
        Ok(())
    }

    fn run(&mut self, events: &Receiver<Event>) -> Result<(), Failure> {
        loop {
            let event = match self.hands.wait() {
                Some(wait) => match events.recv_timeout(wait) {
                    Err(RecvTimeoutError::Timeout) => {
                        self.hands.play()?;
                        continue;
                    }
                    other => other?,
                },
                None => events.recv()?,
            };
            match event {
                Event::Heard(heard) => self.heard(heard)?,
                Event::Asked(ask) => {
                    let wanted = self.asked.hear(&ask);
                    self.hands.become_for(wanted)?;
                }
            }
        }
    }
}

/// Tell whoever listens what a remote said; no one hears it otherwise.
fn tell(listeners: Option<&Listeners>, said: &[voice::Said]) {
    if let (Some(listeners), false) = (listeners, said.is_empty()) {
        listeners.say(said);
    }
}

fn start() -> Result<(), Failure> {
    let hands =
        Hands::open().map_err(|error| format!("no virtual devices (/dev/uinput): {error}"))?;
    let connection = Connection::system()?;
    let (sender, events) = channel();
    bluez::listen(&connection, sender.clone())?;
    let mut listeners = None;
    if let Some(folder) = std::env::var_os("RUNTIME_DIRECTORY") {
        let folder = PathBuf::from(folder);
        asked::listen(&folder.join(SOCKET), sender.clone())?;
        listeners = Some(listeners::listen(
            &folder.join(listeners::SOCKET),
            &connection,
        )?);
    }
    let mut service = Service {
        owner: bluez::owner(&connection),
        connection: &connection,
        hands,
        remotes: Remotes::default(),
        asked: Asked::default(),
        signals: sender,
        listeners,
    };
    service.look();
    service.run(&events)
}

fn main() -> ExitCode {
    match start() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("dashi-remote: {error}");
            ExitCode::FAILURE
        }
    }
}
