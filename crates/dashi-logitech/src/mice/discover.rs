//! Which hidraw nodes to open: a Logitech receiver's HID++ interface (Bolt
//! or Unifying, on USB) and a Logitech device on Bluetooth, each only if
//! its report descriptor declares HID++'s long report. A receiver's paired
//! devices get nodes of their own from the kernel; those are never opened
//! (the receiver speaks for them), nor is any other device.

use super::link::is_hidraw_name;
use super::report::LONG;
use crate::sysfs::Sysfs;

pub(crate) const LOGITECH: u16 = 0x046D;
/// The Logi Bolt receiver.
pub(crate) const BOLT: u16 = 0xC548;
/// Unifying receivers.
pub(crate) const UNIFYING: [u16; 2] = [0xC52B, 0xC532];

const BUS_USB: u32 = 0x0003;
const BUS_BLUETOOTH: u32 = 0x0005;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Kind {
    Bolt,
    Unifying,
    /// A mouse on Bluetooth: its product id is its model.
    Bluetooth(u16),
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Node {
    pub(crate) name: String,
    pub(crate) kind: Kind,
}

/// `HID_ID=0005:0000046D:0000B034` → (bus, vendor, product).
fn hid_id(uevent: &str) -> Option<(u32, u16, u16)> {
    let id = uevent
        .lines()
        .find_map(|line| line.strip_prefix("HID_ID="))?;
    let mut parts = id.split(':').map(|part| u32::from_str_radix(part, 16).ok());
    let (Some(Some(bus)), Some(Some(vendor)), Some(Some(product))) =
        (parts.next(), parts.next(), parts.next())
    else {
        return None;
    };
    Some((
        bus,
        u16::try_from(vendor).ok()?,
        u16::try_from(product).ok()?,
    ))
}

/// Whether a report descriptor declares HID++'s long report (`0x85 0x11`).
fn declares_long(descriptor: &[u8]) -> bool {
    descriptor.windows(2).any(|pair| pair == [0x85, LONG])
}

fn kind_of(bus: u32, vendor: u16, product: u16) -> Option<Kind> {
    if vendor != LOGITECH {
        return None;
    }
    match bus {
        BUS_USB if product == BOLT => Some(Kind::Bolt),
        BUS_USB if UNIFYING.contains(&product) => Some(Kind::Unifying),
        BUS_BLUETOOTH => Some(Kind::Bluetooth(product)),
        _ => None,
    }
}

/// The nodes to open, by name.
pub(crate) fn nodes(sysfs: &Sysfs) -> Vec<Node> {
    sysfs
        .list("class/hidraw")
        .into_iter()
        .filter(|name| is_hidraw_name(name))
        .filter_map(|name| {
            let uevent = sysfs.read(&format!("class/hidraw/{name}/device/uevent"))?;
            let (bus, vendor, product) = hid_id(&uevent)?;
            let kind = kind_of(bus, vendor, product)?;
            let descriptor =
                sysfs.read_bytes(&format!("class/hidraw/{name}/device/report_descriptor"))?;
            declares_long(&descriptor).then_some(Node { name, kind })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sysfs::testing::TempTree;
    use std::fs;

    const HIDPP_DESCRIPTOR: [u8; 8] = [0x06, 0x00, 0xFF, 0x85, 0x10, 0x09, 0x85, 0x11];

    fn node(tree: &TempTree, name: &str, uevent: &str, descriptor: &[u8]) {
        tree.file(&format!("class/hidraw/{name}/device/uevent"), uevent);
        let path = tree
            .path
            .join(format!("class/hidraw/{name}/device/report_descriptor"));
        fs::write(path, descriptor).unwrap();
    }

    #[test]
    fn the_receiver_and_a_bluetooth_mouse_are_found_and_nothing_else() {
        let tree = TempTree::empty();
        // The Bolt receiver's three interfaces: only the HID++ one declares 0x11.
        node(
            &tree,
            "hidraw0",
            "HID_ID=0003:0000046D:0000C548",
            &[0x05, 0x01, 0x85, 0x02],
        );
        node(
            &tree,
            "hidraw2",
            "HID_ID=0003:0000046D:0000C548",
            &HIDPP_DESCRIPTOR,
        );
        // The kernel's node for the mouse behind it: never opened.
        node(
            &tree,
            "hidraw3",
            "HID_ID=0003:0000046D:0000B034",
            &HIDPP_DESCRIPTOR,
        );
        // The 3S on Bluetooth.
        node(
            &tree,
            "hidraw5",
            "HID_ID=0005:0000046D:0000B034",
            &HIDPP_DESCRIPTOR,
        );
        // Another maker's keyboard; the ASUS Slash bar.
        node(
            &tree,
            "hidraw6",
            "HID_ID=0005:000005AC:0000024F",
            &HIDPP_DESCRIPTOR,
        );
        node(
            &tree,
            "hidraw7",
            "HID_ID=0003:00000B05:000019B6",
            &[0x85, 0x5D],
        );
        let found = nodes(&Sysfs::fake(&tree.path));
        assert_eq!(
            found,
            vec![
                Node {
                    name: "hidraw2".into(),
                    kind: Kind::Bolt
                },
                Node {
                    name: "hidraw5".into(),
                    kind: Kind::Bluetooth(0xB034)
                },
            ]
        );
    }
}
