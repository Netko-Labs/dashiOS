//! dashi-remote: a paired Siri Remote's buttons as key presses (docs/tv/design.md, "The remote"). A system service,
//! so the remote works in the login screen and across sessions.
//!
//! It never says which keys were pressed, in its log or anywhere else: passwords are chosen with them.

mod bluez;
mod buttons;
mod keyboard;

use std::collections::HashMap;
use std::process::ExitCode;
use std::sync::mpsc::{Receiver, channel};

use zbus::blocking::Connection;

use bluez::{Heard, Signal};
use buttons::Buttons;
use keyboard::Keyboard;

type Failure = Box<dyn std::error::Error>;

/// A remote being read.
struct Remote {
    device: String,
    buttons: Buttons,
}

/// The remotes being read, by the characteristic their reports come from.
#[derive(Default)]
struct Remotes(HashMap<String, Remote>);

impl Remotes {
    /// Read every remote that is ready and not read yet.
    fn look(&mut self, connection: &Connection) -> zbus::Result<()> {
        let objects = bluez::objects(connection)?;
        for device in bluez::remotes(&objects) {
            if self.0.values().any(|remote| remote.device == device) {
                continue;
            }
            // One that goes while it is asked is found again when it comes back.
            match bluez::subscribe(connection, &objects, &device) {
                Ok(Some(report)) => {
                    println!("a remote is ready");
                    let buttons = Buttons::default();
                    self.0.insert(report, Remote { device, buttons });
                }
                Ok(None) => eprintln!("a remote has no button reports"),
                Err(error) => eprintln!("a remote did not answer: {error}"),
            }
        }
        Ok(())
    }

    /// Stop reading the remotes `gone` picks, letting go of what they held.
    fn drop_where(
        &mut self,
        keyboard: &mut Keyboard,
        gone: impl Fn(&Remote) -> bool,
    ) -> std::io::Result<()> {
        let mut released = Vec::new();
        self.0.retain(|_, remote| {
            let goes = gone(remote);
            if goes {
                println!("a remote went");
                released.extend(remote.buttons.release());
            }
            !goes
        });
        keyboard.press(&released)
    }
}

fn run(
    connection: &Connection,
    keyboard: &mut Keyboard,
    signals: &Receiver<Heard>,
) -> Result<(), Failure> {
    let mut remotes = Remotes::default();
    let mut owner = bluez::owner(connection);
    // BlueZ may not be up yet; it says when it is.
    if let Err(error) = remotes.look(connection) {
        eprintln!("BlueZ did not answer: {error}");
    }
    for heard in signals {
        if !heard.is_true(owner.as_deref()) {
            continue;
        }
        match heard.signal {
            Signal::Value { path, value } => {
                if let Some(remote) = remotes.0.get_mut(&path) {
                    keyboard.press(&remote.buttons.report(&value))?;
                }
            }
            Signal::Gone { path } => {
                remotes.drop_where(keyboard, |remote| remote.device == path)?
            }
            Signal::Restarted => {
                remotes.drop_where(keyboard, |_| true)?;
                owner = bluez::owner(connection);
            }
            Signal::Look => {
                if let Err(error) = remotes.look(connection) {
                    eprintln!("BlueZ did not answer: {error}");
                }
            }
            Signal::Closed => return Err("the system bus closed".into()),
        }
    }
    Ok(())
}

fn start() -> Result<(), Failure> {
    let mut keyboard =
        Keyboard::open().map_err(|error| format!("no virtual keyboard (/dev/uinput): {error}"))?;
    let connection = Connection::system()?;
    let (sender, signals) = channel();
    bluez::listen(&connection, sender)?;
    run(&connection, &mut keyboard, &signals)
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
