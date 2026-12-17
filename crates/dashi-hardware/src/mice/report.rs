//! HID++ reports as they cross a hidraw node (docs/hardware.md, "Mice"):
//! the short report (id 0x10, 7 bytes) and the long one (id 0x11, 20
//! bytes), each `[id, device, feature index or sub id, function and
//! software id or address, parameters…]`. Written from Logitech's HID++ 2.0
//! documents and the bytes OpenLogi recorded from an MX Master 3S
//! (THIRD-PARTY-NOTICES.md); no Solaar code.

/// The short report's id.
pub(crate) const SHORT: u8 = 0x10;
/// The long report's id: every request Dashi sends is long.
pub(crate) const LONG: u8 = 0x11;
pub(crate) const SHORT_LEN: usize = 7;
pub(crate) const LONG_LEN: usize = 20;

/// Dashi's software id, the low nibble of byte 3 of a request, echoed in
/// its reply. The kernel's hid-logitech-hidpp uses 0x1; events carry 0.
pub(crate) const SOFTWARE_ID: u8 = 0x0B;

/// The device index of the receiver itself, and of a mouse on Bluetooth.
pub(crate) const DIRECT: u8 = 0xFF;

/// Byte 2 of a HID++ 2.0 error reply.
pub(crate) const ERROR_20: u8 = 0xFF;
/// Byte 2 of a HID++ 1.0 error reply (a receiver's, or an absent device's).
pub(crate) const ERROR_10: u8 = 0x8F;
/// Byte 2 of a receiver's device-connection notification.
pub(crate) const CONNECTION: u8 = 0x41;
/// Byte 2 of a HID++ 1.0 long register read.
pub(crate) const READ_LONG_REGISTER: u8 = 0x83;

/// One report, of either length; `params` is zero-padded to 16 bytes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Report {
    pub(crate) device: u8,
    /// The feature index (HID++ 2.0) or the sub id (HID++ 1.0).
    pub(crate) feature: u8,
    /// The function and software id (HID++ 2.0) or the register (1.0).
    pub(crate) address: u8,
    pub(crate) params: [u8; 16],
}

impl Report {
    /// A report read from the node, or None for anything not HID++ (the
    /// mouse's ordinary reports on the same node are dropped here, unread).
    pub(crate) fn parse(bytes: &[u8]) -> Option<Self> {
        let len = match *bytes.first()? {
            SHORT => SHORT_LEN,
            LONG => LONG_LEN,
            _ => return None,
        };
        if bytes.len() < len {
            return None;
        }
        let mut params = [0u8; 16];
        params[..len - 4].copy_from_slice(&bytes[4..len]);
        Some(Self {
            device: bytes[1],
            feature: bytes[2],
            address: bytes[3],
            params,
        })
    }

    /// The function number of a HID++ 2.0 report.
    pub(crate) fn function(&self) -> u8 {
        self.address >> 4
    }

    /// The software id: 0 for an event the device sent of its own accord.
    pub(crate) fn software(&self) -> u8 {
        self.address & 0x0F
    }

    pub(crate) fn is_event(&self) -> bool {
        self.software() == 0 && self.feature != ERROR_20 && self.feature != ERROR_10
    }
}

/// A HID++ 2.0 request, always long: `[0x11, device, index, function << 4 |
/// software id, params…]`. Only `features::Call` makes one.
pub(super) fn request(device: u8, index: u8, function: u8, params: &[u8]) -> [u8; LONG_LEN] {
    let mut bytes = [0u8; LONG_LEN];
    bytes[0] = LONG;
    bytes[1] = device;
    bytes[2] = index;
    bytes[3] = (function << 4) | SOFTWARE_ID;
    let n = params.len().min(16);
    bytes[4..4 + n].copy_from_slice(&params[..n]);
    bytes
}

/// A HID++ 1.0 long register read of the receiver: short, `[0x10, 0xFF,
/// 0x83, register, sub, 0, 0]`.
pub(super) fn register_read(register: u8, sub: u8) -> [u8; SHORT_LEN] {
    [SHORT, DIRECT, READ_LONG_REGISTER, register, sub, 0, 0]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hex(text: &str) -> Vec<u8> {
        (0..text.len())
            .step_by(2)
            .map(|i| u8::from_str_radix(&text[i..i + 2], 16).unwrap())
            .collect()
    }

    #[test]
    fn a_long_reply_parses_with_its_parameters() {
        // The 3S's answer to Root.GetFeature(0x1B04): index 9, version 5.
        let report = Report::parse(&hex("11ff000009000500000000000000000000000000")).unwrap();
        assert_eq!((report.device, report.feature), (0xFF, 0x00));
        assert_eq!(&report.params[..3], &[0x09, 0x00, 0x05]);
    }

    #[test]
    fn a_short_report_is_padded() {
        let report = Report::parse(&[0x10, 0x01, 0x41, 0x10, 0x02, 0x34, 0xB0]).unwrap();
        assert_eq!(report.feature, CONNECTION);
        assert_eq!(&report.params[..4], &[0x02, 0x34, 0xB0, 0x00]);
    }

    #[test]
    fn ordinary_reports_and_short_reads_are_not_hidpp() {
        assert_eq!(Report::parse(&[0x02, 0x00, 0x05, 0x00]), None);
        assert_eq!(Report::parse(&[0x11, 0xFF, 0x00]), None);
        assert_eq!(Report::parse(&[]), None);
    }

    #[test]
    fn a_request_carries_dashis_software_id() {
        let bytes = request(0xFF, 0x00, 1, &[0, 0, 0x5A]);
        assert_eq!(&bytes[..7], &[0x11, 0xFF, 0x00, 0x1B, 0x00, 0x00, 0x5A]);
        let report = Report::parse(&bytes).unwrap();
        assert_eq!((report.function(), report.software()), (1, SOFTWARE_ID));
        assert!(!report.is_event());
    }

    #[test]
    fn a_register_read_is_short() {
        assert_eq!(
            register_read(0xB5, 0x51),
            [0x10, 0xFF, 0x83, 0xB5, 0x51, 0x00, 0x00]
        );
    }
}
