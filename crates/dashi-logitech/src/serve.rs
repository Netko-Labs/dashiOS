//! `dev.dashi.Mice1`: the mice's methods and signals. `Changed` is broadcast;
//! `Button`, what a diverted button did, goes only to the session that drives them.

use std::collections::HashMap;
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use zbus::blocking::Connection;
use zbus::zvariant::{OwnedValue, Value};
use zbus::{fdo, interface, message::Header};

use crate::ending::Ending;
use crate::mice::{self, Input, Mice};
use crate::sysfs::Sysfs;
use dashi_device_kit::{polkit, to_fdo};

const BUS_NAME: &str = "dev.dashi.Mice1";
const OBJECT_PATH: &str = "/dev/dashi/Mice1";
const MICE_INTERFACE: &str = "dev.dashi.Mice1";
const ACTION: &str = "dev.dashi.mice.change";

pub(crate) struct Mice1 {
    mice: Arc<Mice>,
    fake: bool,
}

impl Mice1 {
    pub(crate) fn new(mice: Arc<Mice>, fake: bool) -> Self {
        Self { mice, fake }
    }

    async fn everyday(
        &self,
        connection: &zbus::Connection,
        header: &Header<'_>,
    ) -> fdo::Result<()> {
        let sender = header.sender().map(|s| s.as_str());
        match polkit::allowed(connection, sender, ACTION, self.fake).await {
            Ok(true) => Ok(()),
            Ok(false) => Err(fdo::Error::AccessDenied(format!(
                "not authorized for {}",
                ACTION
            ))),
            Err(e) => Err(fdo::Error::Failed(format!("polkit: {e}"))),
        }
    }
}

/// A `Set` value: a boolean or an integer of any width.
fn input(value: &Value<'_>) -> Option<Input> {
    let value = match value {
        Value::Value(inner) => inner.as_ref(),
        other => other,
    };
    Some(match value {
        Value::Bool(b) => Input::Bool(*b),
        Value::U8(n) => Input::Int(i64::from(*n)),
        Value::U16(n) => Input::Int(i64::from(*n)),
        Value::U32(n) => Input::Int(i64::from(*n)),
        Value::I16(n) => Input::Int(i64::from(*n)),
        Value::I32(n) => Input::Int(i64::from(*n)),
        Value::I64(n) => Input::Int(*n),
        Value::U64(n) => Input::Int(i64::try_from(*n).unwrap_or(i64::MAX)),
        _ => return None,
    })
}

#[interface(name = "dev.dashi.Mice1")]
impl Mice1 {
    /// Who drives the mice, and each connected one, as JSON.
    async fn list(&self) -> String {
        self.mice.json().to_string()
    }

    /// Settings of model `id` (`046d:b034`): checked against what it has, saved, sent.
    async fn set(
        &self,
        id: String,
        values: HashMap<String, OwnedValue>,
        #[zbus(connection)] connection: &zbus::Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<String> {
        let mut keys: Vec<&String> = values.keys().collect();
        keys.sort();
        let parsed = keys
            .into_iter()
            .map(|key| {
                input(&values[key])
                    .map(|value| (key.clone(), value))
                    .ok_or_else(|| {
                        fdo::Error::InvalidArgs(format!("{key}: expected a boolean or a number"))
                    })
            })
            .collect::<fdo::Result<Vec<_>>>()?;
        self.everyday(connection, &header).await?;
        self.mice
            .set(&id, &parsed)
            .map(|j| j.to_string())
            .map_err(to_fdo)
    }

    /// Give a button of model `id` an action (docs/hardware.md, "Mice").
    async fn set_button(
        &self,
        id: String,
        control: String,
        action: String,
        #[zbus(connection)] connection: &zbus::Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<String> {
        self.everyday(connection, &header).await?;
        self.mice
            .set_button(&id, &control, &action)
            .map(|j| j.to_string())
            .map_err(to_fdo)
    }

    /// Easy-Switch: send the mouse to its host `host`, counted from 0.
    async fn switch_host(
        &self,
        id: String,
        host: u32,
        #[zbus(connection)] connection: &zbus::Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<String> {
        self.everyday(connection, &header).await?;
        let host =
            u8::try_from(host).map_err(|_| fdo::Error::InvalidArgs("no such host".into()))?;
        self.mice
            .switch_host(&id, host)
            .map(|j| j.to_string())
            .map_err(to_fdo)
    }

    /// The session's word on who drives the mice: `""` for Dashi (this
    /// caller hears `Button`), `openlogi` when OpenLogi's agent runs.
    async fn drive(
        &self,
        other: String,
        #[zbus(connection)] connection: &zbus::Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<String> {
        self.everyday(connection, &header).await?;
        let sender = header
            .sender()
            .map(|s| s.as_str().to_owned())
            .unwrap_or_default();
        self.mice
            .drive(&sender, &other)
            .map(|j| j.to_string())
            .map_err(to_fdo)
    }
}

/// Send `Changed` to everyone and `Button` to the driving session, and let
/// go of the mice when that session leaves the bus.
fn wire(connection: &Connection, mice: &Arc<Mice>) {
    let signals = connection.clone();
    mice.on_change(move |json| {
        let _ = signals.emit_signal(
            None::<&str>,
            OBJECT_PATH,
            MICE_INTERFACE,
            "Changed",
            &(json,),
        );
    });
    let signals = connection.clone();
    mice.on_button(move |owner, json| {
        let _ = signals.emit_signal(Some(owner), OBJECT_PATH, MICE_INTERFACE, "Button", &(json,));
    });
    mice.watch();
    let bus = connection.clone();
    let mice = Arc::clone(mice);
    std::thread::spawn(move || {
        let Ok(proxy) = zbus::blocking::fdo::DBusProxy::new(&bus) else {
            return;
        };
        let Ok(changes) = proxy.receive_name_owner_changed() else {
            return;
        };
        for change in changes {
            if let Ok(args) = change.args()
                && args.new_owner().is_none()
            {
                mice.gone(args.name().as_str());
            }
        }
    });
}

/// How long a stop waits for the mice: a call to one that doesn't answer takes 0.8 s.
const LEAVE_WITHIN: Duration = Duration::from_secs(3);

pub(crate) fn run(sysfs: &Sysfs) -> ExitCode {
    use zbus::blocking::connection::Builder;
    let ending = match Ending::hold() {
        Ok(ending) => ending,
        Err(error) => {
            eprintln!("dashi-logitech: couldn't hold back SIGTERM: {error}");
            return ExitCode::FAILURE;
        }
    };
    let fake = sysfs.is_fake();
    let mice = Arc::new(mice::mice(sysfs));
    let connection = if fake {
        Builder::session()
    } else {
        Builder::system()
    }
    .and_then(|b| b.name(BUS_NAME))
    .and_then(|b| b.serve_at(OBJECT_PATH, Mice1::new(Arc::clone(&mice), fake)))
    .and_then(Builder::build);
    let connection = match connection {
        Ok(connection) => connection,
        Err(error) => {
            eprintln!("dashi-logitech: couldn't take {BUS_NAME}: {error}");
            return ExitCode::FAILURE;
        }
    };
    wire(&connection, &mice);
    ending.wait();
    if !mice.leave(LEAVE_WITHIN) {
        eprintln!("dashi-logitech: a mouse didn't answer, and may keep its buttons diverted");
    }
    ExitCode::SUCCESS
}
