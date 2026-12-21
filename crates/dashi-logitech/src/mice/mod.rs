//! Logitech mice over HID++ 2.0 (docs/hardware.md, "Mice"): a Bolt or
//! Unifying receiver's paired mice, and mice on Bluetooth. DPI, SmartShift,
//! the wheel, the thumb wheel, Easy-Switch, the battery, and buttons
//! diverted to an action the shell carries out (the gesture button is
//! Overview). From a fixed allowlist: never firmware, pairing, onboard
//! memory or a persistent setting. Written from Logitech's HID++ documents
//! and OpenLogi's recordings (Apache-2.0 OR MIT); no Solaar code (GPL).

mod apply;
mod caps;
mod cli;
mod device;
mod discover;
mod engine;
#[cfg(test)]
mod engine_tests;
mod events;
mod fake;
mod features;
mod json;
mod known;
mod leave;
mod link;
mod report;
mod session;
mod settings;
mod store;
#[cfg(test)]
mod tests;
mod tree;
#[cfg(test)]
mod wire_tests;
mod worker;

pub(crate) use cli::run as cli;
pub(crate) use engine::Mice;
pub(crate) use settings::Input;

use crate::sysfs::Sysfs;
use link::{Hidraw, Link, Opener};

/// How a node is opened on this tree: `/dev/hidrawN`, or on a fake tree the
/// fake 3S that `DIR/dashi-hidpp/hidrawN` describes (tree.rs).
fn opener(sysfs: &Sysfs) -> Box<Opener> {
    if !sysfs.is_fake() {
        return Box::new(|node| Ok(Box::new(Hidraw::open(node)?) as Box<dyn Link>));
    }
    let root = sysfs.root().to_path_buf();
    Box::new(move |node| tree::open(&root, node))
}

/// The mice on this tree.
pub(crate) fn mice(sysfs: &Sysfs) -> Mice {
    Mice::new(sysfs.clone(), opener(sysfs))
}
