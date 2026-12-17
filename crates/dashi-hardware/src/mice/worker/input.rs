//! A node's events: a diverted button pressed, held with movement, or let
//! go, passed on to the driving session; a mouse waking, connecting or
//! leaving; the battery. Nothing but what a diverted button did is passed on.

use serde_json::json;

use super::Worker;
use crate::mice::caps::Battery;
use crate::mice::events::{self, Event};
use crate::mice::report::Report;
use crate::mice::settings::control_key;

impl Worker<'_> {
    pub(super) fn event(&mut self, report: &Report) {
        if let Some(Event::Link { device, online }) = events::link(report) {
            return self.link(device, online);
        }
        let device = report.device;
        let Some(event) = self
            .mice
            .get(&device)
            .and_then(|l| l.mouse.as_ref())
            .and_then(|m| events::decode(m, report))
        else {
            return;
        };
        match event {
            Event::Held(now) => self.held(device, now),
            Event::Moved { dx, dy } => self.moved(device, dx, dy),
            Event::Reconfigure => {
                let key = self
                    .mice
                    .get(&device)
                    .map(|l| l.key.clone())
                    .unwrap_or_default();
                self.connect(device, key);
            }
            Event::Battery { unified, reply } => {
                if let Some(mouse) = self.mice.get_mut(&device).and_then(|l| l.mouse.as_mut()) {
                    mouse.caps.battery = Some(if unified {
                        Battery::unified(&reply)
                    } else {
                        Battery::legacy(&reply)
                    });
                }
                self.publish(device);
            }
            Event::Link { .. } => {}
        }
    }

    /// A receiver's device came or went: connect it (it woke), or let its buttons go up.
    fn link(&mut self, device: u8, online: bool) {
        let Some(key) = self.mice.get(&device).map(|l| l.key.clone()) else {
            return;
        };
        if online {
            return self.connect(device, key);
        }
        self.held(device, Vec::new());
        if let Some(live) = self.mice.get_mut(&device) {
            live.mouse = None;
            live.silent = true;
        }
        self.publish(device);
    }

    fn held(&mut self, device: u8, now: Vec<u16>) {
        let Some(live) = self.mice.get_mut(&device) else {
            return;
        };
        let changes = events::presses(&live.held, &now);
        live.held = now;
        for (cid, down) in changes {
            self.send(device, cid, if down { "down" } else { "up" }, 0, 0);
        }
    }

    fn moved(&mut self, device: u8, dx: i16, dy: i16) {
        let Some(live) = self.mice.get(&device) else {
            return;
        };
        let Some(cid) = live
            .held
            .iter()
            .copied()
            .find(|cid| live.diverted.raw_xy.contains(cid))
        else {
            return;
        };
        self.send(device, cid, "move", dx, dy);
    }

    /// What a diverted button did, and nothing else.
    fn send(&self, device: u8, cid: u16, phase: &str, dx: i16, dy: i16) {
        let Some(live) = self.mice.get(&device) else {
            return;
        };
        if !live.diverted.buttons.contains(&cid) {
            return;
        }
        let action = self
            .inner
            .state()
            .settings
            .get(&live.key)
            .cloned()
            .unwrap_or_default()
            .action(cid)
            .to_owned();
        let dpi = live
            .mouse
            .as_ref()
            .and_then(|m| m.caps.dpi.as_ref())
            .map(|d| d.value);
        self.inner.button(&json!({
            "mouse": live.key,
            "control": control_key(cid),
            "action": action,
            "phase": phase,
            "dx": dx,
            "dy": dy,
            "dpi": dpi,
        }));
    }
}
