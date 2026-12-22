//! One node's conversation: a request, then reports read until its reply
//! (the same device, index, function and Dashi's software id) or an error
//! for it. Events that come meanwhile are kept, in order, for the worker;
//! replies to other programs' requests (the kernel's) are dropped.

use std::collections::VecDeque;
use std::io;
use std::time::{Duration, Instant};

use super::features::{Call, Feature, PAIRING_REGISTER};
use super::link::Link;
use super::report::{
    CONNECTION, ERROR_10, ERROR_20, READ_LONG_REGISTER, Report, SOFTWARE_ID, register_read,
};

/// How long a reply may take. A sleeping mouse behind a receiver answers
/// with an error at once; one on Bluetooth may not answer at all.
pub(crate) const REPLY_WITHIN: Duration = Duration::from_millis(800);

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum HidppError {
    /// The device answered with an error (HID++ 2.0's or 1.0's code).
    Refused(u8),
    /// No reply in time.
    Timeout,
    /// The node failed or went away.
    Io(String),
    /// The feature isn't on this device.
    Absent,
}

impl From<io::Error> for HidppError {
    fn from(error: io::Error) -> Self {
        HidppError::Io(error.to_string())
    }
}

pub(crate) struct Session {
    link: Box<dyn Link>,
    events: VecDeque<Report>,
    within: Duration,
}

impl Session {
    pub(crate) fn new(link: Box<dyn Link>) -> Self {
        Self {
            link,
            events: VecDeque::new(),
            within: REPLY_WITHIN,
        }
    }

    /// Call `call` on `device`, whose feature is at `index`; the reply's 16 parameter bytes.
    pub(crate) fn call(
        &mut self,
        device: u8,
        index: u8,
        call: &Call,
    ) -> Result<[u8; 16], HidppError> {
        if index == 0 && call.feature != Feature::Root {
            return Err(HidppError::Absent);
        }
        self.link.write(&call.frame(device, index))?;
        let address = (call.function << 4) | SOFTWARE_ID;
        self.wait(|report| {
            if report.device != device {
                return None;
            }
            if report.feature == index && report.address == address {
                return Some(Ok(report.params));
            }
            let error = (report.feature == ERROR_20 || report.feature == ERROR_10)
                && report.address == index
                && report.params[0] == address;
            error.then(|| Err(HidppError::Refused(report.params[1])))
        })
    }

    /// The receiver's pairing information for one sub-register (0x5N, 0x2N).
    pub(crate) fn pairing(&mut self, sub: u8) -> Result<[u8; 16], HidppError> {
        self.link.write(&register_read(PAIRING_REGISTER, sub))?;
        self.wait(|report| {
            if report.device != super::report::DIRECT {
                return None;
            }
            if report.feature == READ_LONG_REGISTER
                && report.address == PAIRING_REGISTER
                && report.params[0] == sub
            {
                return Some(Ok(report.params));
            }
            let error = report.feature == ERROR_10
                && report.address == READ_LONG_REGISTER
                && report.params[0] == PAIRING_REGISTER;
            error.then(|| Err(HidppError::Refused(report.params[1])))
        })
    }

    fn wait(
        &mut self,
        mut matches: impl FnMut(&Report) -> Option<Result<[u8; 16], HidppError>>,
    ) -> Result<[u8; 16], HidppError> {
        let deadline = Instant::now() + self.within;
        loop {
            let left = deadline.saturating_duration_since(Instant::now());
            if left.is_zero() {
                return Err(HidppError::Timeout);
            }
            let Some(bytes) = self.link.read(left)? else {
                continue;
            };
            let Some(report) = Report::parse(&bytes) else {
                continue;
            };
            if let Some(result) = matches(&report) {
                return result;
            }
            if report.is_event() || report.feature == CONNECTION {
                self.events.push_back(report);
            }
        }
    }

    /// The next event: one kept while waiting, else one read within `timeout`.
    pub(crate) fn next_event(&mut self, timeout: Duration) -> Result<Option<Report>, HidppError> {
        if let Some(report) = self.events.pop_front() {
            return Ok(Some(report));
        }
        let Some(bytes) = self.link.read(timeout)? else {
            return Ok(None);
        };
        Ok(Report::parse(&bytes).filter(|r| r.is_event() || r.feature == CONNECTION))
    }
}
