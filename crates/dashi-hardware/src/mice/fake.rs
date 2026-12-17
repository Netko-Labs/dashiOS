//! A fake MX Master 3S for tests and fake trees (`--sysfs-root`): its
//! feature table, controls and replies are the bytes OpenLogi recorded from
//! a real one (fixtures/devices/mx-master-3s-001, Apache-2.0 OR MIT,
//! THIRD-PARTY-NOTICES.md), on Bluetooth (device 0xFF) or behind a Bolt
//! receiver (slot 1). It keeps what it is set to, logs every request, and
//! answers an index Dashi must never use (its DFU, reset, GPIO…) by noting
//! it in `forbidden`.

use std::collections::VecDeque;
use std::io;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use super::link::Link;
use super::report::{DIRECT, ERROR_10, ERROR_20, LONG, LONG_LEN, Report, SHORT};

/// The 3S's feature table: index → feature id, as recorded.
pub(crate) const TABLE: [u16; 36] = [
    0x0000, 0x0001, 0x0003, 0x0005, 0x1D4B, 0x0020, 0x0021, 0x0007, 0x1004, 0x1B04, 0x1814, 0x1815,
    0x2250, 0x2201, 0x2110, 0x2121, 0x2150, 0x2251, 0x00C3, 0x1802, 0x1803, 0x1806, 0x1816, 0x1805,
    0x1830, 0x1891, 0x18A1, 0x1E00, 0x1E02, 0x1602, 0x1EB0, 0x1861, 0x9300, 0x9001, 0x1E22, 0x9205,
];

/// The 3S's eight controls (0x1B04 function 1's replies, as recorded).
pub(crate) const CONTROLS: [[u8; 9]; 8] = [
    [0x00, 0x50, 0x00, 0x38, 0x01, 0x00, 0x01, 0x01, 0x04],
    [0x00, 0x51, 0x00, 0x39, 0x01, 0x00, 0x01, 0x01, 0x04],
    [0x00, 0x52, 0x00, 0x3A, 0x31, 0x00, 0x02, 0x03, 0x05],
    [0x00, 0x53, 0x00, 0x3C, 0x31, 0x00, 0x02, 0x03, 0x05],
    [0x00, 0x56, 0x00, 0x3E, 0x31, 0x00, 0x02, 0x03, 0x05],
    [0x00, 0xC3, 0x00, 0xA9, 0x31, 0x00, 0x02, 0x03, 0x05],
    [0x00, 0xC4, 0x00, 0x9D, 0x31, 0x00, 0x02, 0x03, 0x05],
    [0x00, 0xD7, 0x00, 0xB4, 0xA0, 0x00, 0x03, 0x00, 0x03],
];

/// Its DPI list (sensor 0): 200, every 50 up to 8000.
const DPI_LIST: [u8; 7] = [0x00, 0x00, 0xC8, 0xE0, 0x32, 0x1F, 0x40];

#[derive(Debug)]
pub(crate) struct FakeState {
    /// 0xFF on Bluetooth, 1 behind a receiver.
    pub(crate) device: u8,
    pub(crate) receiver: bool,
    pub(crate) dpi: u16,
    pub(crate) smart_shift: [u8; 2],
    pub(crate) wheel: [u8; 3],
    pub(crate) thumb: u8,
    pub(crate) host: u8,
    /// Control id → reporting flags as last set.
    pub(crate) reporting: Vec<(u16, u8)>,
    /// Every request written, as bytes.
    pub(crate) requests: Vec<Vec<u8>>,
    /// Indices of features off the allowlist that were asked for.
    pub(crate) forbidden: Vec<u8>,
    /// Asleep: answers nothing but an error.
    pub(crate) asleep: bool,
    outbox: VecDeque<Vec<u8>>,
}

#[derive(Clone)]
pub(crate) struct FakeMouse(pub(crate) Arc<Mutex<FakeState>>);

impl FakeMouse {
    pub(crate) fn new(receiver: bool) -> Self {
        Self(Arc::new(Mutex::new(FakeState {
            device: if receiver { 1 } else { DIRECT },
            receiver,
            dpi: 1000,
            smart_shift: [0x02, 0x0A],
            wheel: [0x00, 0x00, 0x00],
            thumb: 0x00,
            host: 0,
            reporting: Vec::new(),
            requests: Vec::new(),
            forbidden: Vec::new(),
            asleep: false,
            outbox: VecDeque::new(),
        })))
    }

    pub(crate) fn state(&self) -> MutexGuard<'_, FakeState> {
        self.0.lock().unwrap_or_else(|p| p.into_inner())
    }

    /// A report the mouse sends of its own accord (`[0x11, device, index, function << 4, …]`).
    pub(crate) fn send(&self, report: &[u8]) {
        let mut bytes = report.to_vec();
        bytes.resize(LONG_LEN, 0);
        self.state().outbox.push_back(bytes);
    }
}

fn long(device: u8, feature: u8, address: u8, params: &[u8]) -> Vec<u8> {
    let mut bytes = vec![LONG, device, feature, address];
    bytes.extend_from_slice(params);
    bytes.resize(LONG_LEN, 0);
    bytes
}

impl FakeState {
    fn answer(&mut self, report: &Report) -> Option<Vec<u8>> {
        if self.receiver && report.device == DIRECT {
            return Some(self.register(report));
        }
        if report.device != self.device || self.asleep {
            // HID++ 1.0's "unknown device" (or a sleeping one) from the receiver.
            return Some(vec![
                SHORT,
                report.device,
                ERROR_10,
                report.feature,
                report.address,
                0x09,
                0,
            ]);
        }
        let id = TABLE.get(usize::from(report.feature)).copied();
        let reply = match id {
            Some(id) => self.feature(id, report),
            None => None,
        };
        Some(match reply {
            Some(params) => long(report.device, report.feature, report.address, &params),
            None => long(
                report.device,
                ERROR_20,
                report.feature,
                &[report.address, 0x05],
            ),
        })
    }

    /// The receiver's pairing register: slot 1 holds the 3S (model 0xB034).
    fn register(&self, report: &Report) -> Vec<u8> {
        if report.feature == 0x83 && report.address == 0xB5 && report.params[0] == 0x51 {
            return long(
                DIRECT,
                0x83,
                0xB5,
                &[0x51, 0x02, 0x34, 0xB0, 0x4F, 0x4C, 0x44, 0x01],
            );
        }
        vec![
            SHORT,
            DIRECT,
            ERROR_10,
            report.feature,
            report.address,
            0x02,
            0,
        ]
    }

    fn feature(&mut self, id: u16, report: &Report) -> Option<Vec<u8>> {
        let p = report.params;
        if super::features::Feature::from_id(id).is_none() {
            self.forbidden.push(report.feature);
            return None;
        }
        Some(match (id, report.function()) {
            (0x0000, 0) => {
                let asked = u16::from_be_bytes([p[0], p[1]]);
                let index = TABLE.iter().position(|f| *f == asked).unwrap_or(0);
                vec![u8::try_from(index).unwrap_or(0), 0, 0]
            }
            (0x0000, 1) => vec![4, 5, p[2]],
            (0x0005, 0) => vec![12],
            (0x0005, 1) => {
                let name = b"MX Master 3S";
                name.get(usize::from(p[0])..).unwrap_or_default().to_vec()
            }
            (0x0005, 2) => vec![3],
            (0x1004, 1) => vec![45, 0x04, 0x00],
            (0x1B04, 0) => vec![8],
            (0x1B04, 1) => CONTROLS.get(usize::from(p[0]))?.to_vec(),
            (0x1B04, 3) => {
                let cid = u16::from_be_bytes([p[0], p[1]]);
                self.reporting.retain(|(c, _)| *c != cid);
                self.reporting.push((cid, p[2]));
                p[..5].to_vec()
            }
            (0x1814, 0) => vec![3, self.host, 0],
            (0x1814, 1) => {
                self.host = p[0];
                vec![]
            }
            (0x1815, 1) => vec![p[0], u8::from(p[0] == 0), 0x05],
            (0x2201, 1) => DPI_LIST.to_vec(),
            (0x2201, 2) => {
                let [hi, lo] = self.dpi.to_be_bytes();
                vec![0, hi, lo, 0x03, 0xE8]
            }
            (0x2201, 3) => {
                self.dpi = u16::from_be_bytes([p[1], p[2]]);
                p[..3].to_vec()
            }
            (0x2110, 0) => vec![self.smart_shift[0], self.smart_shift[1], 0x0A],
            (0x2110, 1) => {
                for (i, value) in p[..2].iter().enumerate() {
                    if *value != 0 {
                        self.smart_shift[i] = *value;
                    }
                }
                vec![self.smart_shift[0], self.smart_shift[1], 0x0A]
            }
            (0x2121, 1) => self.wheel.to_vec(),
            (0x2121, 2) => {
                self.wheel.copy_from_slice(&p[..3]);
                self.wheel.to_vec()
            }
            (0x2150, 1) => vec![0, self.thumb],
            (0x2150, 2) => {
                self.thumb = p[1];
                vec![0, self.thumb]
            }
            _ => return None,
        })
    }
}

impl Link for FakeMouse {
    fn write(&mut self, report: &[u8]) -> io::Result<()> {
        let mut state = self.state();
        state.requests.push(report.to_vec());
        if let Some(parsed) = Report::parse(report)
            && let Some(reply) = state.answer(&parsed)
        {
            state.outbox.push_back(reply);
        }
        Ok(())
    }

    fn read(&mut self, timeout: Duration) -> io::Result<Option<Vec<u8>>> {
        let next = self.state().outbox.pop_front();
        if next.is_none() {
            // Nothing to say: wait a little, as a quiet node does.
            std::thread::sleep(timeout.min(Duration::from_millis(5)));
        }
        Ok(next)
    }
}
