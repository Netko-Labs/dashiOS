//! A monitor's own thread: asks it what it has once per plug-in, then
//! writes what is asked, one request at a time on its bus, newest value per
//! control, reading each back once nothing more waits.

use std::sync::Arc;

use super::monitors::{Inner, Status};
use super::probe::probe;
use super::queue::Queue;
use super::session::Got;

/// A monitor's thread: ask it once, then write what is asked, newest value
/// per control, reading each back once nothing more waits.
pub(super) fn run(inner: Arc<Inner>, name: String, buses: Vec<u32>, queue: Arc<Queue>) {
    let probed = probe(&buses, inner.open.as_ref(), inner.sleep);
    let current = inner.update(&name, &queue, |entry| match &probed {
        Some(found) => {
            entry.status = Status::Ready;
            entry.controls = found.controls.clone();
            entry.model = found.caps.model.clone();
        }
        None => entry.status = Status::NoDdc,
    });
    if !current {
        return;
    }
    inner.changed();
    let Some(mut found) = probed else {
        return;
    };
    loop {
        let writes = {
            let mut pending = queue.pending();
            while pending.writes.is_empty() && !pending.stop {
                pending = queue.wake.wait(pending).unwrap_or_else(|p| p.into_inner());
            }
            if pending.stop {
                return;
            }
            pending.busy = true;
            std::mem::take(&mut pending.writes)
        };
        for (control, value) in &writes {
            if let Err(error) = found.session.set(*control, *value) {
                eprintln!(
                    "dashi-hardware: {name}: {} not written: {error}",
                    control.name()
                );
            }
        }
        if !queue.pending().writes.is_empty() {
            continue;
        }
        let mut read = Vec::new();
        for control in writes.keys() {
            if let Ok(Got::Value { max, value }) = found.session.get(control.code()) {
                read.push((*control, max, value));
            }
        }
        inner.update(&name, &queue, |entry| {
            for (control, max, value) in read {
                if let Some(offered) = entry.controls.get_mut(&control) {
                    offered.max = max;
                    offered.value = value;
                }
            }
        });
        queue.pending().busy = false;
        inner.changed();
    }
}
