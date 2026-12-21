//! A HID++ node: `/dev/hidrawN` (a Logitech receiver, or a mouse on
//! Bluetooth), or a fake mouse. Reports are read with a timeout, so one
//! thread both waits on the mouse and hears what the service asks.

use std::fs::{File, OpenOptions};
use std::io::{self, Read, Write};
use std::os::fd::AsRawFd;
use std::os::unix::fs::OpenOptionsExt;
use std::time::Duration;

/// Where reports go and come from.
pub(crate) trait Link: Send {
    fn write(&mut self, report: &[u8]) -> io::Result<()>;
    /// The next report, or None when none came within `timeout`.
    fn read(&mut self, timeout: Duration) -> io::Result<Option<Vec<u8>>>;
}

/// How a node is opened: `/dev/<node>`, or a fake on a fake tree.
pub(crate) type Opener = dyn Fn(&str) -> io::Result<Box<dyn Link>> + Send + Sync;

/// `hidraw` and digits: the only names that become a `/dev` path.
pub(crate) fn is_hidraw_name(name: &str) -> bool {
    name.strip_prefix("hidraw")
        .is_some_and(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()))
}

pub(crate) struct Hidraw {
    file: File,
}

impl Hidraw {
    /// Open `/dev/<node>` (a name found in sysfs and checked, never a caller's text).
    pub(crate) fn open(node: &str) -> io::Result<Self> {
        if !is_hidraw_name(node) {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "not a hidraw node",
            ));
        }
        let file = OpenOptions::new()
            .read(true)
            .write(true)
            .custom_flags(libc::O_CLOEXEC | libc::O_NONBLOCK)
            .open(format!("/dev/{node}"))?;
        Ok(Self { file })
    }
}

impl Link for Hidraw {
    fn write(&mut self, report: &[u8]) -> io::Result<()> {
        self.file.write_all(report)
    }

    fn read(&mut self, timeout: Duration) -> io::Result<Option<Vec<u8>>> {
        let mut poll = libc::pollfd {
            fd: self.file.as_raw_fd(),
            events: libc::POLLIN,
            revents: 0,
        };
        let millis = libc::c_int::try_from(timeout.as_millis()).unwrap_or(libc::c_int::MAX);
        // SAFETY: `poll` is one valid pollfd on our stack for the call's
        // whole length, and `self.file` keeps its descriptor open.
        let ready = unsafe { libc::poll(&raw mut poll, 1, millis) };
        if ready < 0 {
            let error = io::Error::last_os_error();
            return if error.kind() == io::ErrorKind::Interrupted {
                Ok(None)
            } else {
                Err(error)
            };
        }
        if ready == 0 {
            return Ok(None);
        }
        if poll.revents & (libc::POLLERR | libc::POLLHUP | libc::POLLNVAL) != 0 {
            return Err(io::Error::new(
                io::ErrorKind::BrokenPipe,
                "the node went away",
            ));
        }
        let mut buffer = [0u8; 64];
        match self.file.read(&mut buffer) {
            Ok(0) => Err(io::Error::new(
                io::ErrorKind::BrokenPipe,
                "the node went away",
            )),
            Ok(n) => Ok(Some(buffer[..n].to_vec())),
            Err(error) if error.kind() == io::ErrorKind::WouldBlock => Ok(None),
            Err(error) => Err(error),
        }
    }
}
