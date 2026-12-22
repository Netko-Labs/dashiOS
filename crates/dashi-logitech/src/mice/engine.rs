//! The mice the service knows, and who drives them. Dashi opens a node
//! only while a session asked it to (`Drive`); when OpenLogi's agent runs,
//! the session says so and every node is let go, its buttons given back.
//! A node's thread is the only one that talks to it (worker.rs); the
//! methods here change the saved settings and leave word for that thread.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use serde_json::Value;

use super::caps::Caps;
use super::discover;
use super::known::{Driver, Queue, Shared};
use super::link::Opener;
use super::settings::{self, Input, MouseSettings};
use super::store::Store;
use super::{json, worker};
use crate::sysfs::Sysfs;
use dashi_device_kit::OpError;

const POLL: Duration = Duration::from_secs(2);

type Notify = Box<dyn Fn(&str) + Send + Sync>;
type Pressed = Box<dyn Fn(&str, &str) + Send + Sync>;

pub(crate) struct Inner {
    sysfs: Sysfs,
    pub(crate) open: Box<Opener>,
    store: Store,
    state: Mutex<Shared>,
    notify: Mutex<Option<Notify>>,
    pressed: Mutex<Option<Pressed>>,
}

impl Inner {
    pub(crate) fn state(&self) -> MutexGuard<'_, Shared> {
        self.state.lock().unwrap_or_else(|p| p.into_inner())
    }

    pub(crate) fn changed(&self) {
        let text = json::list(&self.state()).to_string();
        if let Ok(notify) = self.notify.lock()
            && let Some(notify) = notify.as_ref()
        {
            notify(&text);
        }
    }

    /// A diverted button's event, to the session that drives the mice and no one else.
    pub(crate) fn button(&self, event: &Value) {
        let Driver::Dashi(owner) = self.state().driver.clone() else {
            return;
        };
        if let Ok(pressed) = self.pressed.lock()
            && let Some(pressed) = pressed.as_ref()
        {
            pressed(&owner, &event.to_string());
        }
    }
}

pub(crate) struct Mice {
    pub(crate) inner: Arc<Inner>,
}

impl Mice {
    pub(crate) fn new(sysfs: Sysfs, open: Box<Opener>) -> Self {
        let store = Store::for_sysfs(&sysfs);
        let settings = store.load();
        Self {
            inner: Arc::new(Inner {
                sysfs,
                open,
                store,
                state: Mutex::new(Shared {
                    driver: Driver::Nobody,
                    nodes: BTreeMap::new(),
                    mice: BTreeMap::new(),
                    settings,
                    ready: BTreeSet::new(),
                    closing: false,
                }),
                notify: Mutex::new(None),
                pressed: Mutex::new(None),
            }),
        }
    }

    /// Called with `List()`'s JSON whenever it changes.
    pub(crate) fn on_change(&self, notify: impl Fn(&str) + Send + Sync + 'static) {
        if let Ok(mut slot) = self.inner.notify.lock() {
            *slot = Some(Box::new(notify));
        }
    }

    /// Called with (the driving session's bus name, the event's JSON) for each diverted button's event.
    pub(crate) fn on_button(&self, pressed: impl Fn(&str, &str) + Send + Sync + 'static) {
        if let Ok(mut slot) = self.inner.pressed.lock() {
            *slot = Some(Box::new(pressed));
        }
    }

    pub(crate) fn json(&self) -> Value {
        json::list(&self.inner.state())
    }

    /// Who drives the mice: `""` from a session means Dashi, for it; any
    /// other word names the program that does, and Dashi lets go.
    pub(crate) fn drive(&self, sender: &str, other: &str) -> Result<Value, OpError> {
        let driver = match other {
            "" => Driver::Dashi(sender.to_owned()),
            "openlogi" => Driver::Other(other.to_owned()),
            _ => {
                return Err(OpError::Invalid(format!(
                    "“{other}” is not a program Dashi knows"
                )));
            }
        };
        self.set_driver(driver);
        Ok(self.json())
    }

    /// The driving session left the bus: let go of every mouse.
    pub(crate) fn gone(&self, name: &str) {
        let driving = matches!(&self.inner.state().driver, Driver::Dashi(owner) if owner == name);
        if driving {
            self.set_driver(Driver::Nobody);
        }
    }

    fn set_driver(&self, driver: Driver) {
        {
            let mut state = self.inner.state();
            if state.closing {
                return;
            }
            state.driver = driver;
            if !matches!(state.driver, Driver::Dashi(_)) {
                state.stop_nodes();
            }
        }
        self.rescan();
        self.inner.changed();
    }

    /// Open each new node while Dashi drives; forget each gone.
    pub(crate) fn rescan(&self) {
        if !matches!(self.inner.state().driver, Driver::Dashi(_)) {
            return;
        }
        let found = discover::nodes(&self.inner.sysfs);
        let mut started = Vec::new();
        {
            let mut state = self.inner.state();
            // Let go while the tree was read: open nothing.
            if !matches!(state.driver, Driver::Dashi(_)) {
                return;
            }
            state.nodes.retain(|name, queue| {
                let keep = found.iter().any(|node| &node.name == name);
                if !keep {
                    queue.pending().stop = true;
                }
                keep
            });
            for node in found {
                if !state.nodes.contains_key(&node.name) {
                    let queue = Arc::new(Queue::default());
                    state.nodes.insert(node.name.clone(), Arc::clone(&queue));
                    started.push((node, queue));
                }
            }
        }
        for (node, queue) in started {
            let inner = Arc::clone(&self.inner);
            std::thread::spawn(move || worker::run(&inner, &node, &queue));
        }
    }

    /// Rescan now and every two seconds, on a thread of its own.
    pub(crate) fn watch(&self) {
        let mice = Mice {
            inner: Arc::clone(&self.inner),
        };
        std::thread::spawn(move || {
            loop {
                mice.rescan();
                std::thread::sleep(POLL);
            }
        });
    }

    /// The caps of a connected mouse of model `key`, or why there is none.
    fn caps_of(&self, key: &str) -> Result<Caps, OpError> {
        let state = self.inner.state();
        if !matches!(state.driver, Driver::Dashi(_)) {
            return Err(OpError::NoDevice("Dashi isn't driving the mice".into()));
        }
        state
            .mice
            .values()
            .find(|view| view.key == key && view.online)
            .map(|view| view.caps.clone())
            .ok_or_else(|| OpError::NotFound(format!("a mouse {key}")))
    }

    /// Change settings of model `key`: checked, saved, sent to each one connected.
    pub(crate) fn set(&self, key: &str, values: &[(String, Input)]) -> Result<Value, OpError> {
        let caps = self.caps_of(key)?;
        self.change(key, |settings| {
            values
                .iter()
                .try_for_each(|(name, input)| settings::put(settings, &caps, name, input))
        })
    }

    /// Give a button of model `key` an action.
    pub(crate) fn set_button(
        &self,
        key: &str,
        control: &str,
        action: &str,
    ) -> Result<Value, OpError> {
        let caps = self.caps_of(key)?;
        self.change(key, |settings| {
            settings::put_button(settings, &caps, control, action)
        })
    }

    fn change(
        &self,
        key: &str,
        edit: impl FnOnce(&mut MouseSettings) -> Result<(), String>,
    ) -> Result<Value, OpError> {
        let mut state = self.inner.state();
        let mut settings = state.settings.get(key).cloned().unwrap_or_default();
        edit(&mut settings).map_err(OpError::Invalid)?;
        state.settings.insert(key.to_owned(), settings);
        self.inner
            .store
            .save(&state.settings)
            .map_err(|e| OpError::Io(format!("the mice's settings weren't saved: {e}")))?;
        for (node, _) in state
            .mice
            .iter()
            .filter(|(_, view)| view.key == key)
            .map(|(id, _)| id.clone())
            .collect::<Vec<_>>()
        {
            if let Some(queue) = state.nodes.get(&node) {
                queue.pending().apply.insert(key.to_owned());
            }
        }
        Ok(json::mouse_of(&state, key))
    }

    /// Switch the connected mouse of model `key` to its host `host` (from 0): now, not saved.
    pub(crate) fn switch_host(&self, key: &str, host: u8) -> Result<Value, OpError> {
        let caps = self.caps_of(key)?;
        let hosts = caps
            .hosts
            .ok_or_else(|| OpError::NotFound(format!("Easy-Switch on {key}")))?;
        if host >= hosts.count {
            return Err(OpError::Invalid(format!(
                "host {host}: it has {}",
                hosts.count
            )));
        }
        let state = self.inner.state();
        for ((node, _), _) in state
            .mice
            .iter()
            .filter(|(_, view)| view.key == key && view.online)
        {
            if let Some(queue) = state.nodes.get(node) {
                queue.pending().hosts.push((key.to_owned(), host));
            }
        }
        Ok(json::mouse_of(&state, key))
    }
}
