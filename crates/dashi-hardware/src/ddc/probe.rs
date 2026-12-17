//! Asking a monitor what it has, once per plug-in: the first of its buses
//! that answers, its capabilities, and the value and range of each
//! allowlisted control it offers.

use std::collections::BTreeMap;
use std::io;

use super::caps::{self, Caps};
use super::controls::{Control, Offered};
use super::link::Link;
use super::session::{Got, Session, Sleep};

/// Opens bus N: `/dev/i2c-N`, or a fake monitor.
pub(crate) type Opener = dyn Fn(u32) -> io::Result<Box<dyn Link>> + Send + Sync;

/// A monitor that answered.
pub(crate) struct Probed {
    pub(crate) session: Session,
    pub(crate) caps: Caps,
    pub(crate) controls: BTreeMap<Control, Offered>,
}

/// The first bus that answers, and what the monitor on it offers; `None`
/// when none does (a monitor without DDC/CI, or with it turned off).
pub(crate) fn probe(buses: &[u32], open: &Opener, sleep: Sleep) -> Option<Probed> {
    for &bus in buses {
        let Ok(link) = open(bus) else {
            continue;
        };
        let mut session = Session::new(link, sleep);
        let caps = match session.capabilities() {
            Ok(text) => caps::parse(&text),
            // No capabilities, but it may still answer a Get: then each
            // control is tried by asking for it.
            Err(_) => match session.get(Control::Brightness.code()) {
                Ok(_) => Caps::default(),
                Err(_) => continue,
            },
        };
        let controls = read_controls(&mut session, &caps);
        if controls.is_empty() && caps.vcp.is_empty() {
            continue;
        }
        return Some(Probed {
            session,
            caps,
            controls,
        });
    }
    None
}

/// Each allowlisted control the capabilities offer (all of them, asked one
/// by one, when there were none), with its range and value.
pub(crate) fn read_controls(session: &mut Session, caps: &Caps) -> BTreeMap<Control, Offered> {
    let mut controls = BTreeMap::new();
    let listed = !caps.vcp.is_empty();
    for control in Control::ALL {
        if listed && !caps.offers(control.code()) {
            continue;
        }
        if let Ok(Got::Value { max, value }) = session.get(control.code()) {
            let choices = caps.vcp.get(&control.code()).map(Vec::as_slice);
            controls.insert(control, Offered::new(control, max, value, choices));
        }
    }
    controls
}
