//! A node's own thread: find the mice on it (a receiver's paired slots, or
//! the one Bluetooth mouse), ask each what it has, send its settings; then
//! hear its events and what the service asks, until it is told to stop or
//! the node goes. Settings go again whenever a mouse connects or wakes.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::time::{Duration, Instant};

use super::apply::{self, Diverted};
use super::device::{self, Mouse};
use super::discover::{Kind, Node};
use super::engine::Inner;
use super::features::{Feature, pairing_sub};
use super::known::{Queue, View};
use super::report::DIRECT;
use super::session::Session;
use super::store::key_of;

mod input;

/// How long to wait for an event before looking at what the service asks.
const LISTEN: Duration = Duration::from_millis(if cfg!(test) { 20 } else { 200 });

/// How often a paired mouse that gave no answer is asked again: one asleep
/// when Dashi started is not known yet, so its waking may go unheard.
const ASK_AGAIN: Duration = Duration::from_millis(if cfg!(test) { 40 } else { 3000 });

/// A mouse this thread talks to.
pub(super) struct Live {
    key: String,
    mouse: Option<Mouse>,
    /// It gave no answer (asleep, or gone); false for a device that isn't a mouse.
    silent: bool,
    diverted: Diverted,
    held: Vec<u16>,
}

pub(super) struct Worker<'a> {
    inner: &'a Inner,
    node: &'a Node,
    session: Session,
    mice: BTreeMap<u8, Live>,
}

pub(crate) fn run(inner: &Arc<Inner>, node: &Node, queue: &Arc<Queue>) {
    let link = match (inner.open)(&node.name) {
        Ok(link) => link,
        Err(error) => {
            eprintln!("dashi-hardware: {}: not opened: {error}", node.name);
            forget(inner, node);
            return;
        }
    };
    let mut worker = Worker {
        inner,
        node,
        session: Session::new(link),
        mice: BTreeMap::new(),
    };
    worker.find();
    inner.state().ready.insert(node.name.clone());
    let mut asked = Instant::now();
    loop {
        if asked.elapsed() >= ASK_AGAIN {
            worker.ask_again();
            asked = Instant::now();
        }
        let pending = queue.take();
        if pending.stop {
            worker.release();
            forget(inner, node);
            return;
        }
        for key in &pending.apply {
            worker.apply_key(key);
        }
        for (key, host) in pending.hosts {
            worker.switch_host(&key, host);
        }
        match worker.session.next_event(LISTEN) {
            Ok(Some(report)) => worker.event(&report),
            Ok(None) => {}
            Err(error) => {
                eprintln!("dashi-hardware: {}: {error:?}", node.name);
                forget(inner, node);
                return;
            }
        }
    }
}

/// The node is gone or let go: its mice with it.
fn forget(inner: &Inner, node: &Node) {
    {
        let mut state = inner.state();
        state.nodes.remove(&node.name);
        state.ready.remove(&node.name);
        state.mice.retain(|(name, _), _| name != &node.name);
    }
    inner.changed();
}

impl Worker<'_> {
    /// The mice on this node: each paired slot of a receiver, or the Bluetooth mouse.
    fn find(&mut self) {
        match self.node.kind {
            Kind::Bluetooth(product) => self.connect(DIRECT, key_of(product)),
            Kind::Bolt | Kind::Unifying => {
                let bolt = self.node.kind == Kind::Bolt;
                for slot in 1..=6 {
                    let Some(sub) = pairing_sub(bolt, slot) else {
                        continue;
                    };
                    let Ok(info) = self.session.pairing(sub) else {
                        continue;
                    };
                    // Bolt: the model little-endian in bytes 2–3; Unifying: big-endian in 3–4.
                    let model = if bolt {
                        u16::from_le_bytes([info[2], info[3]])
                    } else {
                        u16::from_be_bytes([info[3], info[4]])
                    };
                    self.connect(slot, key_of(model));
                }
            }
        }
    }

    /// Ask the mouse at `device` what it has and send its settings; one
    /// asleep (or not a mouse) is kept as such until it connects.
    fn connect(&mut self, device: u8, key: String) {
        let probed = device::probe(&mut self.session, device);
        let was = self
            .mice
            .remove(&device)
            .map(|live| live.diverted)
            .unwrap_or_default();
        let mut live = Live {
            key,
            silent: probed.is_err(),
            mouse: probed.ok().flatten(),
            diverted: Diverted::default(),
            held: Vec::new(),
        };
        if let Some(mouse) = live.mouse.as_mut() {
            let settings = self
                .inner
                .state()
                .settings
                .get(&live.key)
                .cloned()
                .unwrap_or_default();
            live.diverted = apply::apply(&mut self.session, mouse, &settings, &was);
        }
        self.mice.insert(device, live);
        self.publish(device);
    }

    /// Connect each mouse that was silent and answers now.
    fn ask_again(&mut self) {
        let silent: Vec<(u8, String)> = self
            .mice
            .iter()
            .filter(|(_, live)| live.silent)
            .map(|(device, live)| (*device, live.key.clone()))
            .collect();
        for (device, key) in silent {
            if device::ping(&mut self.session, device).is_ok() {
                self.connect(device, key);
            }
        }
    }

    /// Put what this thread knows of `device` where `List()` reads it.
    fn publish(&self, device: u8) {
        let Some(live) = self.mice.get(&device) else {
            return;
        };
        {
            let mut state = self.inner.state();
            let id = (self.node.name.clone(), device);
            match &live.mouse {
                Some(mouse) => {
                    state.mice.insert(
                        id,
                        View {
                            key: live.key.clone(),
                            kind: self.node.kind,
                            name: mouse.name.clone(),
                            online: true,
                            caps: mouse.caps.clone(),
                        },
                    );
                }
                None => {
                    if let Some(view) = state.mice.get_mut(&id) {
                        view.online = false;
                    }
                }
            }
        }
        self.inner.changed();
    }

    fn apply_key(&mut self, key: &str) {
        let settings = self
            .inner
            .state()
            .settings
            .get(key)
            .cloned()
            .unwrap_or_default();
        let devices: Vec<u8> = self
            .mice
            .iter()
            .filter(|(_, l)| l.key == key)
            .map(|(d, _)| *d)
            .collect();
        for device in devices {
            let Some(live) = self.mice.get_mut(&device) else {
                continue;
            };
            let Some(mouse) = live.mouse.as_mut() else {
                continue;
            };
            live.diverted = apply::apply(&mut self.session, mouse, &settings, &live.diverted);
            self.publish(device);
        }
    }

    fn switch_host(&mut self, key: &str, host: u8) {
        for live in self.mice.values().filter(|l| l.key == key) {
            if let Some(mouse) = &live.mouse {
                // The mouse leaves at once and may not answer: that is not a failure.
                let _ = mouse.call(&mut self.session, Feature::ChangeHost, 1, &[host]);
            }
        }
    }

    fn release(&mut self) {
        for live in self.mice.values() {
            if let Some(mouse) = &live.mouse {
                apply::release(&mut self.session, mouse, &live.diverted);
            }
        }
    }
}
