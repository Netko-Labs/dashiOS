//! A virtual keyboard with the remote's keys and no others. The compositor takes it as it takes any keyboard plugged
//! in, so the keys work in the login screen and in every app.

use std::io;

use crate::buttons::{KEYS, Press};
use crate::uinput::{Can, Device, EV_KEY};

const PRODUCT: u16 = 1;

pub(crate) struct Keyboard {
    device: Device,
}

impl Keyboard {
    pub(crate) fn open() -> io::Result<Self> {
        let can = Can {
            keys: &KEYS,
            axes: &[],
            properties: &[],
        };
        Ok(Self {
            device: Device::make("Dashi Remote", PRODUCT, &can)?,
        })
    }

    pub(crate) fn press(&mut self, presses: &[Press]) -> io::Result<()> {
        let events: Vec<_> = presses
            .iter()
            .map(|press| (EV_KEY, press.key, i32::from(press.down)))
            .collect();
        self.device.send(&events)
    }
}
