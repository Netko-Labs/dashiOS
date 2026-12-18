//! Who hears the remote's voice: `voice.sock`, beside `touch.sock` in the service's folder (decisions.md D1731).
//! Only the person at the TV may connect: a connection whose user is not the one of seat0's active session, as
//! logind says when it connects, is closed at once, and each new utterance drops any that no longer is.
//!
//! What it hears is frames, each a kind, a length (four bytes, little-endian) and that many bytes:
//!
//! - `B`: an utterance began; JSON `{"rate":16000,"channels":1,"format":"s16le"}`.
//! - `S`: sound: samples, signed 16-bit little-endian, one channel, 16 kHz.
//! - `E`: it ended; JSON `{"why":"released"}` (`finished`, `lost`, `gone`, `broken`).
//!
//! One that connects while an utterance goes on first hears it from its beginning (its first minute), so a listener
//! that waited for the Siri key loses no word; nothing from before the press is ever kept, and nothing at all once
//! the utterance ends.

use std::io::{self, Write};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use zbus::blocking::{Connection, Proxy};
use zbus::zvariant::OwnedObjectPath;

use crate::voice::Said;

/// The socket's name in the service's folder.
pub(crate) const SOCKET: &str = "voice.sock";
/// How long a write to a listener may take before it is dropped: a listener that stops reading never stops the remote.
const PATIENCE: Duration = Duration::from_millis(200);
/// The most listeners at once.
const MOST: usize = 4;
/// What a listener that comes late hears again: the utterance's first minute (2 bytes a sample).
const REPLAY: usize = 60 * 16_000 * 2;
const BEGAN: &[u8] = br#"{"rate":16000,"channels":1,"format":"s16le"}"#;

/// One frame, as it goes out.
pub(crate) fn frame(said: &Said) -> Vec<u8> {
    let (kind, body) = match said {
        Said::Began => (b'B', BEGAN.to_vec()),
        Said::Sound(samples) => (
            b'S',
            samples
                .iter()
                .flat_map(|sample| sample.to_le_bytes())
                .collect(),
        ),
        Said::Ended(why) => (b'E', format!(r#"{{"why":"{}"}}"#, why.word()).into_bytes()),
    };
    let mut out = Vec::with_capacity(5 + body.len());
    out.push(kind);
    out.extend(u32::try_from(body.len()).unwrap_or(u32::MAX).to_le_bytes());
    out.extend(body);
    out
}

/// A listener: whose it is, and where its frames go.
struct Ear {
    user: u32,
    out: Box<dyn Write + Send>,
}

/// The listeners, and the utterance under way as they would hear it again.
#[derive(Default)]
pub(crate) struct Room {
    ears: Vec<Ear>,
    replay: Vec<u8>,
    open: bool,
}

impl Room {
    /// Tell every listener; one that can't be written to goes. A new utterance first drops the listeners of anyone
    /// who is no longer the person at the TV (`allowed`).
    pub(crate) fn say(&mut self, said: &Said, allowed: impl FnOnce() -> Option<u32>) {
        let bytes = frame(said);
        match said {
            Said::Began => {
                let user = allowed();
                self.ears.retain(|ear| Some(ear.user) == user);
                self.replay.clear();
                self.open = true;
            }
            Said::Ended(_) => {
                self.replay = Vec::new();
                self.open = false;
            }
            Said::Sound(_) => {}
        }
        if self.open && self.replay.len() + bytes.len() <= REPLAY {
            self.replay.extend(&bytes);
        }
        self.ears
            .retain_mut(|ear| ear.out.write_all(&bytes).is_ok());
    }

    /// A listener comes: it hears the utterance under way from its beginning, then what follows.
    pub(crate) fn join(&mut self, user: u32, mut out: Box<dyn Write + Send>) -> bool {
        if self.ears.len() >= MOST || (self.open && out.write_all(&self.replay).is_err()) {
            return false;
        }
        self.ears.push(Ear { user, out });
        true
    }
}

/// The room, shared with the thread that lets listeners in.
#[derive(Clone)]
pub(crate) struct Listeners {
    room: Arc<Mutex<Room>>,
    connection: Connection,
}

impl Listeners {
    pub(crate) fn say(&self, said: &[Said]) {
        let Ok(mut room) = self.room.lock() else {
            return;
        };
        for each in said {
            room.say(each, || seat_user(&self.connection));
        }
    }
}

pub(crate) fn listen(path: &Path, connection: &Connection) -> io::Result<Listeners> {
    match std::fs::remove_file(path) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error),
        _ => {}
    }
    let listener = UnixListener::bind(path)?;
    // Anyone may connect, and only the person at the TV is kept: the user changes with the session.
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o666))?;
    let listeners = Listeners {
        room: Arc::default(),
        connection: connection.clone(),
    };
    let doors = listeners.clone();
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let Some(user) = peer(&stream) else { continue };
            if seat_user(&doors.connection) != Some(user)
                || stream.set_write_timeout(Some(PATIENCE)).is_err()
            {
                continue;
            }
            if let Ok(mut room) = doors.room.lock() {
                room.join(user, Box::new(stream));
            }
        }
    });
    Ok(listeners)
}

/// The user at the other end, as the kernel says.
fn peer(stream: &UnixStream) -> Option<u32> {
    use std::os::fd::AsRawFd;
    let mut credentials = libc::ucred {
        pid: 0,
        uid: 0,
        gid: 0,
    };
    let mut size = std::mem::size_of::<libc::ucred>() as libc::socklen_t;
    // SAFETY: the socket is open for the call; `credentials` and `size` are live and the size is the struct's own.
    let done = unsafe {
        libc::getsockopt(
            stream.as_raw_fd(),
            libc::SOL_SOCKET,
            libc::SO_PEERCRED,
            (&raw mut credentials).cast(),
            &raw mut size,
        )
    };
    (done == 0).then_some(credentials.uid)
}

/// The user of seat0's active session: the person at the TV, as logind says. None at the login screen's own user
/// is still a user: the greeter's, which never asks.
fn seat_user(connection: &Connection) -> Option<u32> {
    const LOGIN: &str = "org.freedesktop.login1";
    let seat = Proxy::new(
        connection,
        LOGIN,
        "/org/freedesktop/login1/seat/seat0",
        "org.freedesktop.login1.Seat",
    )
    .ok()?;
    let (_, session): (String, OwnedObjectPath) = seat.get_property("ActiveSession").ok()?;
    let session = Proxy::new(connection, LOGIN, session, "org.freedesktop.login1.Session").ok()?;
    let (user, _): (u32, OwnedObjectPath) = session.get_property("User").ok()?;
    Some(user)
}

#[cfg(test)]
mod tests;
