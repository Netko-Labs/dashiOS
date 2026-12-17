//! The bus a monitor answers on: `/dev/i2c-N` with the monitor's address
//! set (I2C_SLAVE), or a fake monitor. Every frame is checked once more
//! before it is written: only a Get, a Capabilities request or a Set of an
//! allowlisted control ever reaches a bus.

use std::fs::{File, OpenOptions};
use std::io::{self, Read, Write};
use std::os::fd::AsRawFd;
use std::os::unix::fs::OpenOptionsExt;

use super::packet::{MONITOR_ADDRESS, allowed_frame};

/// Where frames go and replies come from.
pub(crate) trait Link: Send {
    fn write(&mut self, frame: &[u8]) -> io::Result<()>;
    fn read(&mut self, reply: &mut [u8]) -> io::Result<usize>;
}

/// Write `frame` unless it is one this module never sends.
pub(crate) fn send(link: &mut dyn Link, frame: &[u8]) -> io::Result<()> {
    if !allowed_frame(frame) {
        return Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "a DDC/CI frame outside the allowlist",
        ));
    }
    link.write(frame)
}

/// `/dev/i2c-N`, the monitor's address set.
pub(crate) struct I2cDev {
    file: File,
}

/// The i2c-dev ioctl that sets the address the next reads and writes go to.
const I2C_SLAVE: libc::c_ulong = 0x0703;

impl I2cDev {
    /// Open bus `n` (a number found in sysfs, never a caller's text).
    pub(crate) fn open(n: u32) -> io::Result<Self> {
        let file = OpenOptions::new()
            .read(true)
            .write(true)
            .custom_flags(libc::O_CLOEXEC)
            .open(format!("/dev/i2c-{n}"))?;
        // SAFETY: `file` is an open i2c-dev descriptor for the call's whole
        // length; I2C_SLAVE takes the address as a plain integer argument
        // and touches no memory of ours.
        let result = unsafe {
            libc::ioctl(
                file.as_raw_fd(),
                I2C_SLAVE as _,
                libc::c_ulong::from(MONITOR_ADDRESS),
            )
        };
        if result < 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(Self { file })
    }
}

impl Link for I2cDev {
    fn write(&mut self, frame: &[u8]) -> io::Result<()> {
        self.file.write_all(frame)
    }

    fn read(&mut self, reply: &mut [u8]) -> io::Result<usize> {
        self.file.read(reply)
    }
}
