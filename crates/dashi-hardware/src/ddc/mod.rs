//! External monitors over DDC/CI (docs/hardware.md, "Monitors"): their
//! brightness, contrast, colour preset, volume, input and picture, from a
//! fixed allowlist, over `/dev/i2c-*`. Written from the VESA DDC/CI and
//! MCCS specs; no code from ddcutil (GPL), and no dependency on it.

mod caps;
mod cli;
mod controls;
mod discover;
mod edid;
mod fake;
mod link;
mod monitors;
mod packet;
mod probe;
mod queue;
mod session;
#[cfg(test)]
mod wire_tests;
mod worker;

use std::fs;

pub(crate) use cli::run as cli;
pub(crate) use monitors::Monitors;

use crate::sysfs::Sysfs;
use link::{I2cDev, Link};
use probe::Opener;

/// How bus N is opened on this tree: `/dev/i2c-N`, or on a fake tree the
/// recording `DIR/dashi-ddc/i2c-N.txt` (no file: no answer).
fn opener(sysfs: &Sysfs) -> Box<Opener> {
    if !sysfs.is_fake() {
        return Box::new(|n| Ok(Box::new(I2cDev::open(n)?) as Box<dyn Link>));
    }
    let dir = sysfs.root().join("dashi-ddc");
    Box::new(move |n| {
        let text = fs::read_to_string(dir.join(format!("i2c-{n}.txt")))?;
        Ok(Box::new(fake::FakeMonitor::new(fake::parse_recording(&text))) as Box<dyn Link>)
    })
}

/// The monitors on this tree, asked with the spec's real waits.
pub(crate) fn monitors(sysfs: &Sysfs) -> Monitors {
    Monitors::new(sysfs.clone(), opener(sysfs), std::thread::sleep)
}
