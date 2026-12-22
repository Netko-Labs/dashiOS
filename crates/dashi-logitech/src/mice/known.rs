//! What the service knows of the mice, shared by the methods and the node
//! threads: who drives them, each mouse as last seen, the saved settings,
//! and the word left for each node's thread.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;
use std::sync::{Mutex, MutexGuard};

use super::caps::Caps;
use super::discover::Kind;
use super::settings::MouseSettings;

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum Driver {
    /// No session asked: nothing is opened.
    Nobody,
    /// Dashi drives the mice for the session at this bus name.
    Dashi(String),
    /// Another program does (`openlogi`): Dashi leaves them alone.
    Other(String),
}

/// A mouse as the service last saw it.
#[derive(Clone, Debug)]
pub(crate) struct View {
    pub(crate) key: String,
    pub(crate) kind: Kind,
    pub(crate) name: String,
    pub(crate) online: bool,
    pub(crate) caps: Caps,
}

/// What a node's thread is asked to do next.
#[derive(Default)]
pub(crate) struct Pending {
    pub(crate) apply: BTreeSet<String>,
    pub(crate) hosts: Vec<(String, u8)>,
    pub(crate) stop: bool,
}

#[derive(Default)]
pub(crate) struct Queue(Mutex<Pending>);

impl Queue {
    pub(crate) fn pending(&self) -> MutexGuard<'_, Pending> {
        self.0.lock().unwrap_or_else(|p| p.into_inner())
    }

    pub(crate) fn take(&self) -> Pending {
        std::mem::take(&mut *self.pending())
    }
}

pub(crate) struct Shared {
    pub(crate) driver: Driver,
    pub(crate) nodes: BTreeMap<String, Arc<Queue>>,
    /// (node, device index) → the mouse there.
    pub(crate) mice: BTreeMap<(String, u8), View>,
    pub(crate) settings: BTreeMap<String, MouseSettings>,
    /// Nodes whose mice have all been asked once.
    pub(crate) ready: BTreeSet<String>,
    /// The service is stopping (leave.rs): nobody drives the mice from here on.
    pub(crate) closing: bool,
}

impl Shared {
    /// Leave word for every node's thread to let go.
    pub(crate) fn stop_nodes(&self) {
        for queue in self.nodes.values() {
            queue.pending().stop = true;
        }
    }
}
