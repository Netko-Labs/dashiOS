//! BlueZ, as a client: which paired remotes there are, where each one's button reports come from, and the reports as
//! they arrive. Pairing and trust are not decided here: only a remote that is already paired and trusted is read.
//!
//! Reports come as GATT notifications. BlueZ also makes a hidraw node for the remote, but it stays silent
//! (docs/tv/notes/remote.md, "What the bench has shown").

use std::collections::HashMap;
use std::sync::mpsc::Sender;

use zbus::blocking::{Connection, MessageIterator, Proxy};
use zbus::zvariant::{OwnedObjectPath, OwnedValue, Value};
use zbus::{MatchRule, Message};

use crate::Event;
use crate::buttons::BUTTONS_REPORT;
use crate::touch::TOUCH_REPORT;
use crate::voice::VOICE_REPORT;

const BLUEZ: &str = "org.bluez";
const BUS: &str = "org.freedesktop.DBus";
const DEVICE: &str = "org.bluez.Device1";
const CHARACTERISTIC: &str = "org.bluez.GattCharacteristic1";
const DESCRIPTOR: &str = "org.bluez.GattDescriptor1";
/// A HID report, and the descriptor that says which one it is.
const REPORT: &str = "00002a4d-0000-1000-8000-00805f9b34fb";
const REPORT_REFERENCE: &str = "00002908-0000-1000-8000-00805f9b34fb";
/// The Siri Remotes whose buttons are laid out as `buttons.rs` has them: A2540 and A2854. The black ones are not.
const MODELS: [&str; 2] = ["bluetooth:v004Cp0314", "bluetooth:v004Cp0315"];

type Properties = HashMap<String, OwnedValue>;
pub(crate) type Objects = HashMap<OwnedObjectPath, HashMap<String, Properties>>;

/// What BlueZ said, as far as a remote goes.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Signal {
    /// A characteristic's new value.
    Value { path: String, value: Vec<u8> },
    /// A report that came on the socket BlueZ gave this service alone (`AcquireNotify`): the voice.
    Acquired { path: String, value: Vec<u8> },
    /// A device's link went.
    Gone { path: String },
    /// Something came, went or was paired: look again.
    Look,
    /// BlueZ itself stopped or started: nothing known about it holds.
    Restarted,
    /// The bus is gone.
    Closed,
}

/// A signal and the connection it came from, which the bus vouches for.
#[derive(Debug)]
pub(crate) struct Heard {
    sender: String,
    pub(crate) signal: Signal,
}

impl Heard {
    /// Whether it may be believed. Any program can send this one a signal that looks like BlueZ's, and what BlueZ says
    /// here ends as a person's key presses: so only the connection that owns `org.bluez` (`owner`) says what a remote
    /// did, and only the bus itself says who that is.
    pub(crate) fn is_true(&self, owner: Option<&str>) -> bool {
        match self.signal {
            Signal::Restarted => self.sender == BUS,
            Signal::Closed | Signal::Acquired { .. } => true,
            _ => owner == Some(self.sender.as_str()),
        }
    }
}

/// The connection that is BlueZ now; None while it doesn't run.
pub(crate) fn owner(connection: &Connection) -> Option<String> {
    let name = BLUEZ.try_into().ok()?;
    let bus = zbus::blocking::fdo::DBusProxy::new(connection).ok()?;
    Some(bus.get_name_owner(name).ok()?.to_string())
}

/// Send every signal from BlueZ to `signals`, from a thread of its own: the bus must be read while calls wait.
pub(crate) fn listen(connection: &Connection, signals: Sender<Event>) -> zbus::Result<()> {
    let from_bluez = MatchRule::builder()
        .msg_type(zbus::message::Type::Signal)
        .sender(BLUEZ)?
        .build();
    let owner = MatchRule::builder()
        .msg_type(zbus::message::Type::Signal)
        .sender(BUS)?
        .member("NameOwnerChanged")?
        .arg(0, BLUEZ)?
        .build();
    for rule in [from_bluez, owner] {
        let messages = MessageIterator::for_match_rule(rule, connection, None)?;
        let signals = signals.clone();
        std::thread::spawn(move || {
            for heard in messages
                .map_while(Result::ok)
                .filter_map(|message| heard(&message))
            {
                if signals.send(Event::Heard(heard)).is_err() {
                    return;
                }
            }
            // The reader is told; if it is gone too, there is nobody to tell.
            let _ = signals.send(Event::Heard(Heard {
                sender: String::new(),
                signal: Signal::Closed,
            }));
        });
    }
    Ok(())
}

fn heard(message: &Message) -> Option<Heard> {
    let header = message.header();
    let signal = match header.member()?.as_str() {
        "PropertiesChanged" => {
            let body = message.body();
            let (interface, changed, _): (String, HashMap<String, Value<'_>>, Vec<String>) =
                body.deserialize().ok()?;
            changed_signal(header.path()?.to_string(), &interface, &changed)?
        }
        "InterfacesAdded" | "InterfacesRemoved" => Signal::Look,
        "NameOwnerChanged" => Signal::Restarted,
        _ => return None,
    };
    Some(Heard {
        sender: header.sender()?.to_string(),
        signal,
    })
}

fn changed_signal(
    path: String,
    interface: &str,
    changed: &HashMap<String, Value<'_>>,
) -> Option<Signal> {
    match interface {
        CHARACTERISTIC => match changed.get("Value")? {
            Value::Array(bytes) => {
                let value = bytes
                    .iter()
                    .map(|byte| u8::try_from(byte).ok())
                    .collect::<Option<_>>()?;
                Some(Signal::Value { path, value })
            }
            _ => None,
        },
        DEVICE => match (changed.get("Connected"), changed.get("ServicesResolved")) {
            (Some(Value::Bool(false)), _) => Some(Signal::Gone { path }),
            (_, Some(Value::Bool(true))) => Some(Signal::Look),
            _ if changed.contains_key("Trusted") || changed.contains_key("Paired") => {
                Some(Signal::Look)
            }
            _ => None,
        },
        _ => None,
    }
}

pub(crate) fn objects(connection: &Connection) -> zbus::Result<Objects> {
    Proxy::new(connection, BLUEZ, "/", "org.freedesktop.DBus.ObjectManager")?
        .call("GetManagedObjects", &())
}

fn says(properties: &Properties, name: &str) -> bool {
    matches!(
        properties.get(name).map(|value| &**value),
        Some(Value::Bool(true))
    )
}

fn text<'a>(properties: &'a Properties, name: &str) -> &'a str {
    match properties.get(name).map(|value| &**value) {
        Some(Value::Str(text)) => text.as_str(),
        _ => "",
    }
}

/// The remotes that may be read now: paired, trusted, one of `MODELS`, and connected with their services known.
pub(crate) fn remotes(objects: &Objects) -> Vec<String> {
    objects
        .iter()
        .filter_map(|(path, interfaces)| Some((path, interfaces.get(DEVICE)?)))
        .filter(|(_, device)| {
            let modalias = text(device, "Modalias");
            MODELS.iter().any(|model| modalias.starts_with(model))
                && ["Paired", "Trusted", "Connected", "ServicesResolved"]
                    .iter()
                    .all(|name| says(device, name))
        })
        .map(|(path, _)| path.to_string())
        .collect()
}

fn belongs(path: &str, owner: &str) -> bool {
    path.strip_prefix(owner)
        .is_some_and(|rest| rest.starts_with('/'))
}

/// Each of a device's HID reports with the descriptor that names it: (characteristic, descriptor).
pub(crate) fn reports(objects: &Objects, device: &str) -> Vec<(String, String)> {
    let with = |interface: &'static str, uuid: &'static str, owner: String| {
        objects.iter().filter_map(move |(path, interfaces)| {
            let here = text(interfaces.get(interface)?, "UUID").eq_ignore_ascii_case(uuid)
                && belongs(path.as_str(), &owner);
            here.then(|| path.to_string())
        })
    };
    with(CHARACTERISTIC, REPORT, device.to_owned())
        .flat_map(|report| {
            with(DESCRIPTOR, REPORT_REFERENCE, report.clone())
                .map(move |reference| (report.clone(), reference))
        })
        .collect()
}

/// What a report says.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Says {
    Buttons,
    Touch,
    Voice,
}

/// Start the reports of `device` that are read; the characteristics they come from, with what each says. The voice
/// comes on a socket of the service's own (`acquire`), the rest as the bus's signals.
pub(crate) fn subscribe(
    connection: &Connection,
    objects: &Objects,
    device: &str,
    signals: &Sender<Event>,
) -> zbus::Result<Vec<(String, Says)>> {
    let mut started = Vec::new();
    for (report, reference) in reports(objects, device) {
        let no_options: HashMap<&str, Value<'_>> = HashMap::new();
        let id: Vec<u8> = Proxy::new(connection, BLUEZ, reference, DESCRIPTOR)?
            .call("ReadValue", &(no_options,))?;
        // The report's ID, then its type: 1 is input.
        let says = match id[..] {
            [BUTTONS_REPORT, 1] => Says::Buttons,
            [TOUCH_REPORT, 1] => Says::Touch,
            [VOICE_REPORT, 1] => Says::Voice,
            _ => continue,
        };
        if says == Says::Voice {
            match acquire(connection, &report, signals.clone()) {
                Ok(()) => started.push((report, says)),
                Err(error) => eprintln!("the remote's voice is not heard: {error}"),
            }
            continue;
        }
        let answer: zbus::Result<()> =
            Proxy::new(connection, BLUEZ, report.clone(), CHARACTERISTIC)?.call("StartNotify", &());
        // A bonded remote that came back may still be sending them.
        if let Err(error) = answer
            && !already_started(&error)
        {
            return Err(error);
        }
        started.push((report, says));
    }
    Ok(started)
}

/// Take the voice's notifications for this service alone. A signal on the system bus may be heard by any process on
/// it; a socket BlueZ hands over is this service's, and while it holds it BlueZ refuses everyone else's `StartNotify`
/// (decisions.md D1731). Each read is one report; the thread ends when the link does.
fn acquire(connection: &Connection, report: &str, signals: Sender<Event>) -> zbus::Result<()> {
    let no_options: HashMap<&str, Value<'_>> = HashMap::new();
    let (socket, _mtu): (zbus::zvariant::OwnedFd, u16) =
        Proxy::new(connection, BLUEZ, report.to_owned(), CHARACTERISTIC)?
            .call("AcquireNotify", &(no_options,))?;
    let mut socket = std::fs::File::from(std::os::fd::OwnedFd::from(socket));
    let path = report.to_owned();
    std::thread::spawn(move || {
        let mut buffer = [0; 512];
        while let Ok(length @ 1..) = std::io::Read::read(&mut socket, &mut buffer) {
            let value = buffer[..length].to_vec();
            let signal = Signal::Acquired {
                path: path.clone(),
                value,
            };
            let heard = Heard {
                sender: String::new(),
                signal,
            };
            if signals.send(Event::Heard(heard)).is_err() {
                return;
            }
        }
    });
    Ok(())
}

fn already_started(error: &zbus::Error) -> bool {
    matches!(error, zbus::Error::MethodError(name, ..) if name.as_str() == "org.bluez.Error.InProgress")
}

#[cfg(test)]
mod tests;
