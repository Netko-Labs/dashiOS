//! One conversation with a monitor: a request, the spec's wait, the reply,
//! its checksum, and retries. Slow and flaky by nature, so every request is
//! tried a few times, and a busy monitor (the null message) is asked again.

use std::io;
use std::time::Duration;

use super::controls::Control;
use super::link::{Link, send};
use super::packet::{REPLY_LEN, Reply, Request, VCP_REPLY_LEN, parse};

const ATTEMPTS: usize = 4;
/// Between attempts, and after every request before the next (MCCS's 50 ms
/// between messages, doubled for a monitor that just failed).
const RETRY_MS: u64 = 100;
const BETWEEN_MS: u64 = 50;
/// The longest capabilities string read (MCCS strings are well under this).
const CAPS_MAX: usize = 4096;

/// How long to wait: `std::thread::sleep`, or nothing in tests.
pub(crate) type Sleep = fn(Duration);

#[derive(Debug)]
pub(crate) enum Failure {
    /// The bus failed (unplugged, no device at 0x37).
    Io(io::Error),
    /// The monitor answered nothing usable, every time.
    NoAnswer,
}

impl std::fmt::Display for Failure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Failure::Io(error) => write!(f, "{error}"),
            Failure::NoAnswer => f.write_str("no answer"),
        }
    }
}

pub(crate) struct Session {
    link: Box<dyn Link>,
    sleep: Sleep,
}

/// A Get VCP's answer.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Got {
    Value { max: u16, value: u16 },
    Unsupported,
}

impl Session {
    pub(crate) fn new(link: Box<dyn Link>, sleep: Sleep) -> Self {
        Self { link, sleep }
    }

    fn wait(&self, ms: u64) {
        (self.sleep)(Duration::from_millis(ms));
    }

    /// Ask, wait, read; retried on a bad or busy reply. An error from the
    /// bus is retried too: a monitor waking may NAK once.
    fn ask(
        &mut self,
        request: Request,
        length: usize,
        accept: impl Fn(&Reply) -> bool,
    ) -> Result<Reply, Failure> {
        let frame = request.frame();
        let mut last = Failure::NoAnswer;
        for attempt in 0..ATTEMPTS {
            if attempt > 0 {
                self.wait(RETRY_MS);
            }
            if let Err(error) = send(self.link.as_mut(), &frame) {
                if error.kind() == io::ErrorKind::PermissionDenied {
                    return Err(Failure::Io(error));
                }
                last = Failure::Io(error);
                continue;
            }
            self.wait(request.wait_ms());
            let mut reply = vec![0u8; length];
            match self.link.read(&mut reply) {
                Ok(n) => match parse(&reply[..n]) {
                    Ok(parsed) if accept(&parsed) => {
                        self.wait(BETWEEN_MS);
                        return Ok(parsed);
                    }
                    _ => last = Failure::NoAnswer,
                },
                Err(error) => last = Failure::Io(error),
            }
        }
        Err(last)
    }

    pub(crate) fn get(&mut self, code: u8) -> Result<Got, Failure> {
        let reply = self.ask(Request::Get(code), VCP_REPLY_LEN, |reply| {
            matches!(reply, Reply::Vcp { code: c, .. } | Reply::Unsupported(c) if *c == code)
        })?;
        Ok(match reply {
            Reply::Vcp { max, value, .. } => Got::Value { max, value },
            _ => Got::Unsupported,
        })
    }

    /// Write a control (no reply), then the spec's wait.
    pub(crate) fn set(&mut self, control: Control, value: u16) -> Result<(), Failure> {
        let request = Request::Set(control, value);
        send(self.link.as_mut(), &request.frame()).map_err(Failure::Io)?;
        self.wait(request.wait_ms());
        Ok(())
    }

    /// The capabilities string, fragment by fragment.
    pub(crate) fn capabilities(&mut self) -> Result<String, Failure> {
        let mut text = Vec::new();
        loop {
            let offset = text.len() as u16;
            let reply = self.ask(
                Request::Capabilities(offset),
                REPLY_LEN,
                |reply| matches!(reply, Reply::Capabilities { offset: o, .. } if *o == offset),
            )?;
            let Reply::Capabilities { text: part, .. } = reply else {
                return Err(Failure::NoAnswer);
            };
            if part.is_empty() {
                break;
            }
            let ended = part.contains(&0);
            text.extend(part.into_iter().take_while(|b| *b != 0));
            if ended || text.len() >= CAPS_MAX {
                break;
            }
        }
        if text.is_empty() {
            return Err(Failure::NoAnswer);
        }
        Ok(String::from_utf8_lossy(&text).into_owned())
    }
}
