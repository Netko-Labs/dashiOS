//! What the virtual keyboard and the virtual trackpad share: a device made through `/dev/uinput`, and the events
//! written to it. The device goes when its file closes.

use std::fs::{File, OpenOptions};
use std::io::{self, Write};
use std::os::fd::AsRawFd;
use std::os::unix::fs::OpenOptionsExt;

pub(crate) const EV_SYN: u16 = 0;
pub(crate) const EV_KEY: u16 = 1;
pub(crate) const EV_ABS: u16 = 3;
const BUS_VIRTUAL: u16 = 6;

// linux/uinput.h: `_IO('U', 1)`, `_IOW('U', 3, struct uinput_setup)`, `_IOW('U', 4, struct uinput_abs_setup)`,
// `_IOW('U', 100 | 101 | 103 | 110, int)`.
const UI_DEV_CREATE: libc::c_ulong = 0x5501;
const UI_DEV_SETUP: libc::c_ulong = 0x405c_5503;
const UI_ABS_SETUP: libc::c_ulong = 0x401c_5504;
const UI_SET_EVBIT: libc::c_ulong = 0x4004_5564;
const UI_SET_KEYBIT: libc::c_ulong = 0x4004_5565;
const UI_SET_ABSBIT: libc::c_ulong = 0x4004_5567;
const UI_SET_PROPBIT: libc::c_ulong = 0x4004_556e;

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

/// The kernel's `struct uinput_abs_setup` (28 bytes).
#[repr(C)]
struct AbsSetup {
    code: u16,
    value: i32,
    minimum: i32,
    maximum: i32,
    fuzz: i32,
    flat: i32,
    resolution: i32,
}

/// An absolute axis: what it goes from and to, and how many of its units are a millimetre.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Axis {
    pub(crate) code: u16,
    pub(crate) from: i32,
    pub(crate) to: i32,
    pub(crate) per_mm: i32,
}

/// What a device can send.
pub(crate) struct Can<'a> {
    pub(crate) keys: &'a [u16],
    pub(crate) axes: &'a [Axis],
    pub(crate) properties: &'a [u16],
}

pub(crate) struct Device {
    file: File,
}

impl Device {
    /// `product` tells Dashi's virtual devices apart: libinput takes two with the same one for parts of one device.
    pub(crate) fn make(name: &str, product: u16, can: &Can<'_>) -> io::Result<Self> {
        let file = OpenOptions::new()
            .write(true)
            .custom_flags(libc::O_NONBLOCK)
            .open("/dev/uinput")?;
        set(&file, UI_SET_EVBIT, EV_KEY)?;
        for &key in can.keys {
            set(&file, UI_SET_KEYBIT, key)?;
        }
        if !can.axes.is_empty() {
            set(&file, UI_SET_EVBIT, EV_ABS)?;
        }
        for &property in can.properties {
            set(&file, UI_SET_PROPBIT, property)?;
        }
        for axis in can.axes {
            set(&file, UI_SET_ABSBIT, axis.code)?;
            let setup = AbsSetup {
                code: axis.code,
                value: 0,
                minimum: axis.from,
                maximum: axis.to,
                fuzz: 0,
                flat: 0,
                resolution: axis.per_mm,
            };
            // SAFETY: UI_ABS_SETUP reads one `struct uinput_abs_setup`, which `setup` is, and keeps no pointer to it;
            // the descriptor is open for as long as `file` is borrowed.
            check(unsafe { libc::ioctl(file.as_raw_fd(), UI_ABS_SETUP as _, &raw const setup) })?;
        }
        let mut called = [0; 80];
        for (to, from) in called.iter_mut().take(79).zip(name.bytes()) {
            *to = from;
        }
        let setup = Setup {
            bustype: BUS_VIRTUAL,
            vendor: 0,
            product,
            version: 1,
            name: called,
            ff_effects_max: 0,
        };
        // SAFETY: UI_DEV_SETUP reads one `struct uinput_setup`, which `setup` is, and keeps no pointer to it; the
        // descriptor is open for as long as `file` is borrowed.
        check(unsafe { libc::ioctl(file.as_raw_fd(), UI_DEV_SETUP as _, &raw const setup) })?;
        // SAFETY: UI_DEV_CREATE takes no argument; the descriptor is open as above.
        check(unsafe { libc::ioctl(file.as_raw_fd(), UI_DEV_CREATE as _) })?;
        Ok(Self { file })
    }

    /// The events (type, code, value), together: one report's changes are one moment.
    pub(crate) fn send(&mut self, events: &[(u16, u16, i32)]) -> io::Result<()> {
        if events.is_empty() {
            return Ok(());
        }
        let mut frame = Vec::with_capacity((events.len() + 1) * EVENT);
        for &(kind, code, value) in events {
            event(&mut frame, kind, code, value);
        }
        event(&mut frame, EV_SYN, 0, 0);
        self.file.write_all(&frame)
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
fn set(file: &File, request: libc::c_ulong, bit: u16) -> io::Result<()> {
    // SAFETY: every request here takes an int by value and touches no memory of ours; the descriptor is open while
    // `file` is borrowed.
    check(unsafe { libc::ioctl(file.as_raw_fd(), request as _, libc::c_int::from(bit)) })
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
        assert_eq!(
            size_of::<AbsSetup>(),
            (UI_ABS_SETUP >> 16 & 0x3fff) as usize
        );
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
