//! `dev.dashi.Hardware1.Mice` on dashi-hardware's object (docs/hardware.md,
//! "Mice"): its own interface, so an applet allowed the mice
//! (`hardware.mice`) reaches nothing of the machine. `Changed` is
//! broadcast; `Button`, what a diverted button did, goes only to the
//! session that drives the mice.

use std::collections::HashMap;
use std::sync::Arc;

use zbus::blocking::Connection;
use zbus::zvariant::{OwnedValue, Value};
use zbus::{fdo, interface, message::Header};

use super::convert::to_fdo;
use super::{OBJECT_PATH, Shared, polkit};
use crate::knobs::Action;
use crate::mice::Input;

pub(crate) const MICE_INTERFACE: &str = "dev.dashi.Hardware1.Mice";

pub(crate) struct Mice1 {
    shared: Arc<Shared>,
    fake: bool,
}

impl Mice1 {
    pub(crate) fn new(shared: Arc<Shared>, fake: bool) -> Self {
        Self { shared, fake }
    }

    async fn everyday(
        &self,
        connection: &zbus::Connection,
        header: &Header<'_>,
    ) -> fdo::Result<()> {
        let sender = header.sender().map(|s| s.as_str());
        match polkit::allowed(connection, sender, Action::Everyday, self.fake).await {
            Ok(true) => Ok(()),
            Ok(false) => Err(fdo::Error::AccessDenied(format!(
                "not authorized for {}",
                Action::Everyday.id()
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

#[interface(name = "dev.dashi.Hardware1.Mice")]
impl Mice1 {
    /// Who drives the mice, and each connected one, as JSON.
    async fn list(&self) -> String {
        self.shared.mice.json().to_string()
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
        self.shared
            .mice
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
        self.shared
            .mice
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
        self.shared
            .mice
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
        self.shared
            .mice
            .drive(&sender, &other)
            .map(|j| j.to_string())
            .map_err(to_fdo)
    }
}

/// Send `Changed` to everyone and `Button` to the driving session, and let
/// go of the mice when that session leaves the bus.
pub(crate) fn wire(connection: &Connection, shared: &Arc<Shared>) {
    let signals = connection.clone();
    shared.mice.on_change(move |json| {
        let _ = signals.emit_signal(
            None::<&str>,
            OBJECT_PATH,
            MICE_INTERFACE,
            "Changed",
            &(json,),
        );
    });
    let signals = connection.clone();
    shared.mice.on_button(move |owner, json| {
        let _ = signals.emit_signal(Some(owner), OBJECT_PATH, MICE_INTERFACE, "Button", &(json,));
    });
    shared.mice.watch();
    let bus = connection.clone();
    let shared = Arc::clone(shared);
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
                shared.mice.gone(args.name().as_str());
            }
        }
    });
}
