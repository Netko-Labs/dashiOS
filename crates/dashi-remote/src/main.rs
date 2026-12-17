//! dashi-remote: a paired Siri Remote as a keyboard and a trackpad (docs/tv/design.md, "The remote"). A system
//! service, so the remote works in the login screen and across sessions.
//!
//! It never says which keys were pressed or where a thumb went, in its log or anywhere else: passwords are chosen
//! with them.

mod asked;
mod bluez;
mod buttons;
mod hands;
mod keyboard;
mod pad;
mod steps;
mod touch;
mod uinput;

use std::collections::HashMap;
use std::io;
use std::path::PathBuf;
use std::process::ExitCode;
use std::sync::mpsc::{Receiver, RecvTimeoutError, channel};
use std::time::Duration;

use zbus::blocking::Connection;

use asked::{Ask, Asked};
use bluez::{Heard, Says, Signal};
use buttons::Buttons;
use hands::Hands;
use touch::Touches;

type Failure = Box<dyn std::error::Error>;

/// What the service waits for.
#[derive(Debug)]
pub(crate) enum Event {
    Heard(Heard),
    Asked(Ask),
}

/// The socket in the service's own folder (`RuntimeDirectory=`); none when it is run by hand without one.
const SOCKET: &str = "touch.sock";
/// Touch reports come in bursts, two or three made 15 ms apart arriving together. Each written as it came would be a
/// leap to whoever measures speed, so only the last of a burst is: this is how long one waits for the next.
const BURST: Duration = Duration::from_millis(3);

/// A remote being read.
struct Remote {
    buttons: Buttons,
    /// The characteristics its reports come from.
    reports: Vec<(String, Says)>,
}

/// The remotes being read, by device.
#[derive(Default)]
struct Remotes(HashMap<String, Remote>);

impl Remotes {
    /// Read every remote that is ready and not read yet.
    fn look(&mut self, connection: &Connection) -> zbus::Result<()> {
        let objects = bluez::objects(connection)?;
        for device in bluez::remotes(&objects) {
            if self.0.contains_key(&device) {
                continue;
            }
            // One that goes while it is asked is found again when it comes back.
            match bluez::subscribe(connection, &objects, &device) {
                Ok(reports) if reports.iter().any(|(_, says)| *says == Says::Buttons) => {
                    println!("a remote is ready");
                    let buttons = Buttons::default();
                    self.0.insert(device, Remote { buttons, reports });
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

    /// Stop reading the remotes `gone` picks, letting go of what they held.
    fn drop_where(&mut self, hands: &mut Hands, gone: impl Fn(&str) -> bool) -> io::Result<()> {
        let mut released = Vec::new();
        let mut went = false;
        self.0.retain(|device, remote| {
            let goes = gone(device);
            if goes {
                println!("a remote went");
                went = true;
                released.extend(remote.buttons.release());
            }
            !goes
        });
        if !went {
            return Ok(());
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
    /// The last touch of a burst that may not be over.
    touched: Option<Touches>,
}

impl Service<'_> {
    fn look(&mut self) {
        // BlueZ may not be up yet; it says when it is.
        if let Err(error) = self.remotes.look(self.connection) {
            eprintln!("BlueZ did not answer: {error}");
        }
    }

    fn settle(&mut self) -> io::Result<()> {
        match self.touched.take() {
            Some(touches) => self.hands.touch(&touches),
            None => Ok(()),
        }
    }

    fn report(&mut self, path: &str, value: &[u8]) -> io::Result<()> {
        let Some((remote, says)) = self.remotes.from(path) else {
            return Ok(());
        };
        match says {
            Says::Buttons => {
                let presses = remote.buttons.report(value);
                self.settle()?;
                self.hands.press(&presses)
            }
            Says::Touch => {
                let Some(touches) = touch::touches(value) else {
                    return Ok(());
                };
                // A finger that came, went or was joined is said on its own: only movement is run together.
                let count = |touches: &Touches| touches.fingers.map(|finger| finger.is_some());
                if self
                    .touched
                    .is_some_and(|last| count(&last) != count(&touches))
                {
                    self.settle()?;
                }
                self.touched = Some(touches);
                Ok(())
            }
        }
    }

    fn heard(&mut self, heard: Heard) -> Result<(), Failure> {
        if !heard.is_true(self.owner.as_deref()) {
            return Ok(());
        }
        match heard.signal {
            Signal::Value { path, value } => self.report(&path, &value)?,
            Signal::Gone { path } => self
                .remotes
                .drop_where(&mut self.hands, |device| device == path)?,
            Signal::Restarted => {
                self.remotes.drop_where(&mut self.hands, |_| true)?;
                self.owner = bluez::owner(self.connection);
            }
            Signal::Look => self.look(),
            Signal::Closed => return Err("the system bus closed".into()),
        }
        Ok(())
    }

    fn run(&mut self, events: &Receiver<Event>) -> Result<(), Failure> {
        loop {
            let event = if self.touched.is_some() {
                match events.recv_timeout(BURST) {
                    Err(RecvTimeoutError::Timeout) => {
                        self.settle()?;
                        continue;
                    }
                    other => other?,
                }
            } else {
                events.recv()?
            };
            match event {
                Event::Heard(heard) => self.heard(heard)?,
                Event::Asked(ask) => {
                    self.settle()?;
                    let wanted = self.asked.hear(&ask);
                    self.hands.become_for(wanted)?;
                }
            }
        }
    }
}

fn start() -> Result<(), Failure> {
    let hands =
        Hands::open().map_err(|error| format!("no virtual devices (/dev/uinput): {error}"))?;
    let connection = Connection::system()?;
    let (sender, events) = channel();
    bluez::listen(&connection, sender.clone())?;
    if let Some(folder) = std::env::var_os("RUNTIME_DIRECTORY") {
        asked::listen(&PathBuf::from(folder).join(SOCKET), sender)?;
    }
    let mut service = Service {
        owner: bluez::owner(&connection),
        connection: &connection,
        hands,
        remotes: Remotes::default(),
        asked: Asked::default(),
        touched: None,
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
