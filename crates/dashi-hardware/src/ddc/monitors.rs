//! The monitors the service knows: found by a poll of `/sys/class/drm`
//! (every two seconds, cheap reads), each asked once per plug-in on a
//! thread of its own, and written from that thread, one request at a time
//! per bus. Writes coalesce: a dragged slider leaves one value waiting, the
//! newest, never a queue. Nothing here takes the machine lock, and no
//! method waits on a monitor: `Displays` answers from what is known.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use serde_json::{Value, json};

use super::controls::{Control, Offered, checked};
use super::discover::{self, Connector};
use super::edid::{self, Identity};
use super::probe::Opener;
use super::queue::Queue;
use super::session::Sleep;
use super::worker;
use crate::machine::OpError;
use crate::sysfs::Sysfs;

const POLL: Duration = Duration::from_secs(2);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Status {
    Probing,
    Ready,
    /// Asked once and never answered: not asked again until it is plugged in again.
    NoDdc,
}

pub(super) struct Entry {
    card: String,
    edid: Vec<u8>,
    identity: Identity,
    pub(super) model: Option<String>,
    pub(super) status: Status,
    pub(super) controls: BTreeMap<Control, Offered>,
    queue: Arc<Queue>,
}

type Notify = Box<dyn Fn(&str) + Send + Sync>;

pub(super) struct Inner {
    sysfs: Sysfs,
    pub(super) open: Box<Opener>,
    pub(super) sleep: Sleep,
    state: Mutex<BTreeMap<String, Entry>>,
    notify: Mutex<Option<Notify>>,
}

pub(crate) struct Monitors {
    inner: Arc<Inner>,
}

impl Inner {
    fn state(&self) -> MutexGuard<'_, BTreeMap<String, Entry>> {
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn json(&self) -> Value {
        let displays: Vec<Value> = self
            .state()
            .iter()
            .map(|(name, entry)| entry_json(name, entry))
            .collect();
        json!({ "displays": displays })
    }

    pub(super) fn changed(&self) {
        let text = self.json().to_string();
        if let Ok(notify) = self.notify.lock()
            && let Some(notify) = notify.as_ref()
        {
            notify(&text);
        }
    }

    /// Runs `change` on the entry `name` if it is still the one `queue` belongs to.
    pub(super) fn update(
        &self,
        name: &str,
        queue: &Arc<Queue>,
        change: impl FnOnce(&mut Entry),
    ) -> bool {
        let mut state = self.state();
        match state.get_mut(name) {
            Some(entry) if Arc::ptr_eq(&entry.queue, queue) => {
                change(entry);
                true
            }
            _ => false,
        }
    }
}

fn entry_json(name: &str, entry: &Entry) -> Value {
    let controls: serde_json::Map<String, Value> = entry
        .controls
        .iter()
        .map(|(control, offered)| {
            let value = if offered.choices.is_empty() {
                json!({"value": offered.value, "min": 0, "max": offered.max})
            } else {
                json!({"value": offered.value, "choices": offered.choices})
            };
            (control.name().to_owned(), value)
        })
        .collect();
    json!({
        "connector": name,
        "card": entry.card,
        "make": entry.identity.make,
        "model": entry.identity.model.clone().or_else(|| entry.model.clone()),
        "ddc": match entry.status {
            Status::Probing => "probing",
            Status::Ready => "ready",
            Status::NoDdc => "none",
        },
        "controls": controls,
    })
}

impl Monitors {
    pub(crate) fn new(sysfs: Sysfs, open: Box<Opener>, sleep: Sleep) -> Self {
        Self {
            inner: Arc::new(Inner {
                sysfs,
                open,
                sleep,
                state: Mutex::new(BTreeMap::new()),
                notify: Mutex::new(None),
            }),
        }
    }

    /// Called with `Displays()`'s JSON whenever it changes.
    pub(crate) fn on_change(&self, notify: impl Fn(&str) + Send + Sync + 'static) {
        if let Ok(mut slot) = self.inner.notify.lock() {
            *slot = Some(Box::new(notify));
        }
    }

    /// Look at the connectors again: start asking each new one, forget each gone.
    pub(crate) fn rescan(&self) {
        let found = discover::connected(&self.inner.sysfs);
        let mut started: Vec<(String, Vec<u32>, Arc<Queue>)> = Vec::new();
        let mut changed = false;
        {
            let mut state = self.inner.state();
            state.retain(|name, entry| {
                let keep = found
                    .iter()
                    .any(|c| &c.name == name && c.edid == entry.edid);
                if !keep {
                    entry.queue.stop();
                    changed = true;
                }
                keep
            });
            for Connector {
                card,
                name,
                buses,
                edid,
            } in found
            {
                if state.contains_key(&name) {
                    continue;
                }
                let queue = Arc::new(Queue::default());
                state.insert(
                    name.clone(),
                    Entry {
                        card,
                        identity: edid::identity(&edid),
                        edid,
                        model: None,
                        status: Status::Probing,
                        controls: BTreeMap::new(),
                        queue: Arc::clone(&queue),
                    },
                );
                started.push((name, buses, queue));
                changed = true;
            }
        }
        for (name, buses, queue) in started {
            let inner = Arc::clone(&self.inner);
            std::thread::spawn(move || worker::run(inner, name, buses, queue));
        }
        if changed {
            self.inner.changed();
        }
    }

    /// Rescan now and every two seconds, on a thread of its own.
    pub(crate) fn watch(&self) {
        let monitors = Monitors {
            inner: Arc::clone(&self.inner),
        };
        std::thread::spawn(move || {
            loop {
                monitors.rescan();
                std::thread::sleep(POLL);
            }
        });
    }

    pub(crate) fn json(&self) -> Value {
        self.inner.json()
    }

    /// Nothing being asked or written (the CLI waits for this; tests too).
    pub(crate) fn settled(&self) -> bool {
        self.inner.state().values().all(|entry| {
            let pending = entry.queue.pending();
            entry.status != Status::Probing && pending.writes.is_empty() && !pending.busy
        })
    }

    /// Change controls on `connector`: each checked against what the
    /// monitor offers, then left for its thread to write. Returns the
    /// display's JSON with the values to be written.
    pub(crate) fn set(&self, connector: &str, values: &[(String, i64)]) -> Result<Value, OpError> {
        let mut state = self.inner.state();
        let entry = state
            .get_mut(connector)
            .ok_or_else(|| OpError::NotFound(format!("a monitor on {connector}")))?;
        if entry.status != Status::Ready {
            return Err(OpError::NoDevice(format!(
                "the monitor on {connector} doesn't answer DDC/CI"
            )));
        }
        let mut writes = Vec::new();
        for (name, asked) in values {
            let control = Control::from_name(name)
                .ok_or_else(|| OpError::Invalid(format!("{name} is not a monitor control")))?;
            let offered = entry.controls.get(&control).ok_or_else(|| {
                OpError::NotFound(format!("{name} on the monitor on {connector}"))
            })?;
            writes.push((
                control,
                checked(control, offered, *asked).map_err(OpError::Invalid)?,
            ));
        }
        for (control, value) in &writes {
            if let Some(offered) = entry.controls.get_mut(control) {
                offered.value = *value;
            }
        }
        {
            let mut pending = entry.queue.pending();
            pending.writes.extend(writes);
        }
        entry.queue.wake.notify_all();
        Ok(entry_json(connector, entry))
    }
}

#[cfg(test)]
#[path = "tests.rs"]
mod tests;
