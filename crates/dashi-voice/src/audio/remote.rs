//! The Siri Remote's microphone, as dashi-remote hears it (docs/voice.md, "The remote"; decisions.md D1731): its
//! socket gives one utterance at a time, while Siri is held, as frames of a kind, a length (four bytes,
//! little-endian) and that many bytes: `B` began, `S` samples (16 kHz, s16le, one channel), `E` ended. A listen
//! on it hears the next utterance, or the one under way from its press, and ends with it, as a key-up ends one.

use std::io::{ErrorKind, Read};
use std::net::Shutdown;
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use super::from_s16le;
use super::pipewire::{Closer, Microphone};

/// Where dashi-remote serves the voice; `DASHI_REMOTE_VOICE_SOCKET` names another.
const SOCKET: &str = "/run/dashi-remote/voice.sock";
/// The longest frame: a second of samples is far more than one ever holds.
const LONGEST: usize = 1 << 20;

pub(crate) fn socket() -> PathBuf {
    std::env::var_os("DASHI_REMOTE_VOICE_SOCKET")
        .map_or_else(|| PathBuf::from(SOCKET), PathBuf::from)
}

pub(crate) fn open(path: &Path) -> Result<Box<dyn Microphone>, String> {
    let stream = UnixStream::connect(path).map_err(|error| match error.kind() {
        ErrorKind::NotFound | ErrorKind::ConnectionRefused => {
            "The remote's microphone isn't here: no Siri Remote service is running.".to_owned()
        }
        ErrorKind::PermissionDenied => "The remote's microphone can't be opened.".to_owned(),
        _ => format!("The remote's microphone can't be opened: {error}"),
    })?;
    Ok(Box::new(Remote::on(stream)?))
}

struct Remote {
    stream: UnixStream,
    /// The same connection, shut from another thread to end a read.
    closing: Arc<UnixStream>,
    closed: Arc<AtomicBool>,
    began: bool,
    /// Samples read and not given yet.
    samples: Vec<f32>,
    /// Why the utterance ended, once it did.
    ended: Option<String>,
}

impl Remote {
    fn on(stream: UnixStream) -> Result<Self, String> {
        let closing = stream
            .try_clone()
            .map_err(|_| "The remote's microphone can't be opened.")?;
        Ok(Self {
            stream,
            closing: Arc::new(closing),
            closed: Arc::default(),
            began: false,
            samples: Vec::new(),
            ended: None,
        })
    }

    /// The next frame; none once the connection ends.
    fn next(&mut self) -> Result<Option<(u8, Vec<u8>)>, String> {
        let mut head = [0; 5];
        match self.stream.read_exact(&mut head) {
            Ok(()) => {}
            Err(error) if error.kind() == ErrorKind::UnexpectedEof => return Ok(None),
            Err(_) if self.closed.load(Ordering::SeqCst) => return Ok(None),
            Err(error) => return Err(format!("The remote's microphone stopped: {error}")),
        }
        let [kind, length @ ..] = head;
        let length = u32::from_le_bytes(length) as usize;
        if length > LONGEST {
            return Err("The remote's microphone sent something that isn't sound.".into());
        }
        let mut body = vec![0; length];
        match self.stream.read_exact(&mut body) {
            Ok(()) => Ok(Some((kind, body))),
            Err(_) if self.closed.load(Ordering::SeqCst) => Ok(None),
            Err(error) => Err(format!("The remote's microphone stopped: {error}")),
        }
    }
}

/// Why, from an `E` frame's `{"why":"…"}`.
fn why(body: &[u8]) -> String {
    serde_json::from_slice::<serde_json::Value>(body)
        .ok()
        .and_then(|value| value.get("why")?.as_str().map(str::to_owned))
        .unwrap_or_default()
}

impl Microphone for Remote {
    fn read(&mut self, frame: &mut [f32]) -> Result<bool, String> {
        while self.samples.len() < frame.len() && self.ended.is_none() {
            match self.next()? {
                // dashi-remote let go of a connection that is not the person's at the TV, or went.
                None if !self.began && !self.closed.load(Ordering::SeqCst) => {
                    return Err(
                        "The remote's microphone is only for whoever is signed in at the TV."
                            .into(),
                    );
                }
                None => break,
                Some((b'B', _)) => self.began = true,
                Some((b'S', body)) if self.began => self.samples.extend(from_s16le(&body)),
                Some((b'E', body)) if self.began => self.ended = Some(why(&body)),
                Some(_) => {}
            }
        }
        if self.samples.is_empty() {
            return Ok(false);
        }
        // The last of an utterance is made up to a whole frame with silence.
        let take = frame.len().min(self.samples.len());
        frame[..take].copy_from_slice(&self.samples[..take]);
        frame[take..].fill(0.0);
        self.samples.drain(..take);
        Ok(true)
    }

    fn closer(&self) -> Closer {
        let (closing, closed) = (self.closing.clone(), self.closed.clone());
        Arc::new(move || {
            closed.store(true, Ordering::SeqCst);
            let _ = closing.shutdown(Shutdown::Both);
        })
    }

    fn let_go(&self) -> bool {
        matches!(self.ended.as_deref(), Some("released" | "finished"))
    }

    fn silent(&self) -> &'static str {
        "The remote's microphone gave no sound. Hold Siri on the remote while you speak."
    }
}

#[cfg(test)]
mod tests;
