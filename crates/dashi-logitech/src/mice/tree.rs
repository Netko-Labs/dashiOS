//! A fake tree's mice (`--sysfs-root DIR`, the VM): node `hidrawN` is the
//! fake 3S when `DIR/dashi-hidpp/hidrawN` exists (`bolt` or `bluetooth`).
//! Lines of hex appended to `DIR/dashi-hidpp/hidrawN.events` are reports
//! the mouse sends (a press of the gesture button, a move), read as they
//! come, so the whole path to Overview can be driven without a mouse.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::Duration;

use super::fake::FakeMouse;
use super::link::{Link, is_hidraw_name};

struct TreeMouse {
    fake: FakeMouse,
    events: PathBuf,
    /// Lines of the events file already sent.
    sent: usize,
}

pub(super) fn open(root: &Path, node: &str) -> io::Result<Box<dyn Link>> {
    if !is_hidraw_name(node) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "not a hidraw node",
        ));
    }
    let dir = root.join("dashi-hidpp");
    let kind = fs::read_to_string(dir.join(node))?;
    let fake = FakeMouse::new(kind.trim() == "bolt");
    let events = dir.join(format!("{node}.events"));
    // What was in the file before the node opened is history, not news.
    let sent = fs::read_to_string(&events).map_or(0, |text| text.lines().count());
    Ok(Box::new(TreeMouse { fake, events, sent }))
}

/// `11 ff 09 00 00 c3` → its bytes; None for a line that isn't hex.
pub(super) fn parse_hex(line: &str) -> Option<Vec<u8>> {
    line.split_whitespace()
        .map(|byte| u8::from_str_radix(byte, 16).ok())
        .collect::<Option<Vec<u8>>>()
        .filter(|bytes| !bytes.is_empty())
}

impl Link for TreeMouse {
    fn write(&mut self, report: &[u8]) -> io::Result<()> {
        self.fake.write(report)
    }

    fn read(&mut self, timeout: Duration) -> io::Result<Option<Vec<u8>>> {
        if let Ok(text) = fs::read_to_string(&self.events) {
            for line in text.lines().skip(self.sent) {
                if let Some(bytes) = parse_hex(line) {
                    self.fake.send(&bytes);
                }
                self.sent += 1;
            }
        }
        self.fake.read(timeout)
    }
}
