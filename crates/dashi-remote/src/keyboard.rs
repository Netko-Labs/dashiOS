//! A virtual keyboard with the remote's keys and no others (`/dev/uinput`). The compositor takes it as it takes any
//! keyboard plugged in, so the keys work in the login screen and in every app.

use std::fs::{File, OpenOptions};
use std::io::{self, Write};
use std::os::fd::AsRawFd;
use std::os::unix::fs::OpenOptionsExt;

use crate::buttons::{KEYS, Press};

const EV_SYN: u16 = 0;
const EV_KEY: u16 = 1;
const BUS_VIRTUAL: u16 = 6;

// linux/uinput.h: `_IO('U', 1)`, `_IOW('U', 3, struct uinput_setup)`, `_IOW('U', 100 | 101, int)`.
const UI_DEV_CREATE: libc::c_ulong = 0x5501;
const UI_DEV_SETUP: libc::c_ulong = 0x405c_5503;
const UI_SET_EVBIT: libc::c_ulong = 0x4004_5564;
const UI_SET_KEYBIT: libc::c_ulong = 0x4004_5565;

/// The kernel's `struct uinput_setup` (92 bytes, which `UI_DEV_SETUP`'s number says too).
#[repr(C)]
struct Setup {
    bustype: u16,
    vendor: u16,
    product: u16,
    version: u16,
    name: [u8; 80],
    ff_effects_max: u32,
}

/// The device goes when this is dropped: the kernel removes it as its file closes.
pub(crate) struct Keyboard {
    device: File,
}

impl Keyboard {
    pub(crate) fn open() -> io::Result<Self> {
        let device = OpenOptions::new()
            .write(true)
            .custom_flags(libc::O_NONBLOCK)
            .open("/dev/uinput")?;
        set(&device, UI_SET_EVBIT, EV_KEY)?;
        for key in KEYS {
            set(&device, UI_SET_KEYBIT, key)?;
        }
        let mut name = [0; 80];
        let said = b"Dashi Remote";
        name[..said.len()].copy_from_slice(said);
        let setup = Setup {
            bustype: BUS_VIRTUAL,
            vendor: 0,
            product: 0,
            version: 1,
            name,
            ff_effects_max: 0,
        };
        // SAFETY: UI_DEV_SETUP reads one `struct uinput_setup`, which `setup` is, and keeps no pointer to it; the
        // descriptor is open for as long as `device` is borrowed.
        check(unsafe { libc::ioctl(device.as_raw_fd(), UI_DEV_SETUP as _, &raw const setup) })?;
        // SAFETY: UI_DEV_CREATE takes no argument; the descriptor is open as above.
        check(unsafe { libc::ioctl(device.as_raw_fd(), UI_DEV_CREATE as _) })?;
        Ok(Self { device })
    }

    /// The keys, together: one report's changes are one moment.
    pub(crate) fn press(&mut self, presses: &[Press]) -> io::Result<()> {
        if presses.is_empty() {
            return Ok(());
        }
        let mut frame = Vec::with_capacity((presses.len() + 1) * EVENT);
        for press in presses {
            event(&mut frame, EV_KEY, press.key, i32::from(press.down));
        }
        event(&mut frame, EV_SYN, 0, 0);
        self.device.write_all(&frame)
    }
}

/// A `struct input_event`: the time (which the kernel fills in), then type, code and value.
const TIME: usize = size_of::<libc::timeval>();
const EVENT: usize = TIME + 8;

fn event(frame: &mut Vec<u8>, kind: u16, code: u16, value: i32) {
    frame.extend_from_slice(&[0; TIME]);
    frame.extend_from_slice(&kind.to_ne_bytes());
    frame.extend_from_slice(&code.to_ne_bytes());
    frame.extend_from_slice(&value.to_ne_bytes());
}

/// One capability bit of the device being made.
fn set(device: &File, request: libc::c_ulong, bit: u16) -> io::Result<()> {
    // SAFETY: both requests take an int by value and touch no memory of ours; the descriptor is open while `device`
    // is borrowed.
    check(unsafe { libc::ioctl(device.as_raw_fd(), request as _, libc::c_int::from(bit)) })
}

fn check(result: libc::c_int) -> io::Result<()> {
    if result < 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_structs_are_the_kernels_sizes() {
        assert_eq!(size_of::<Setup>(), (UI_DEV_SETUP >> 16 & 0x3fff) as usize);
        assert_eq!(EVENT, size_of::<libc::input_event>());
    }

    #[test]
    fn an_event_is_its_time_type_code_and_value() {
        let mut frame = Vec::new();
        event(&mut frame, EV_KEY, 28, 1);
        assert_eq!(frame.len(), EVENT);
        assert!(frame[..TIME].iter().all(|&byte| byte == 0));
        assert_eq!(&frame[TIME + 4..], 1i32.to_ne_bytes());
    }
}
