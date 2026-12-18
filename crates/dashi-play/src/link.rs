//! The embed's socket and the frames sent on it. dashi-play listens; the Metal host connects while the app shows
//! the embed, says the box's size, and releases each buffer once it no longer reads it. A frame is written into a
//! buffer the host has released, at most `BUFFERS` of them: with none free the frame is left out and counted, never
//! queued.

use std::{
    io::IoSlice,
    mem::MaybeUninit,
    os::fd::{AsFd, OwnedFd},
    path::Path,
    sync::{Arc, Mutex, MutexGuard, mpsc::Sender},
};

use rustix::net::{
    AddressFamily, RecvFlags, SendAncillaryBuffer, SendAncillaryMessage, SendFlags, SocketAddrUnix,
    SocketType, accept, bind, listen, recv, send, sendmsg, socket,
};

use crate::{
    fit::Fitted,
    slot::{Pixels, Slot},
    wire::{self, Frame, FromHost},
};

/// The buffers a connection has: one the host shows, one on its way, one to write.
const BUFFERS: usize = 3;

#[derive(Default)]
struct Inner {
    socket: Option<Arc<OwnedFd>>,
    /// The box, in device pixels, once the host has said it.
    size: Option<(u32, u32)>,
    slots: Vec<Slot>,
    next: u64,
    sequence: u64,
    dropped: u64,
}

pub(crate) struct Link {
    inner: Mutex<Inner>,
}

/// What the link tells the player.
pub(crate) enum Heard {
    /// The box has this size now.
    Box,
}

impl Link {
    /// Listens on `path` (a socket only this person can reach) and serves one host at a time on a thread of its own.
    pub(crate) fn listen<T: Send + 'static>(
        path: &Path,
        notes: Sender<T>,
        note: fn(Heard) -> T,
    ) -> Result<Arc<Self>, String> {
        let said =
            |error: rustix::io::Errno| format!("the embed's socket {}: {error}", path.display());
        let _ = std::fs::remove_file(path);
        let listener = socket(AddressFamily::UNIX, SocketType::SEQPACKET, None).map_err(said)?;
        let address = SocketAddrUnix::new(path).map_err(said)?;
        bind(&listener, &address).map_err(said)?;
        std::fs::set_permissions(path, std::os::unix::fs::PermissionsExt::from_mode(0o600))
            .map_err(|error| format!("{}: {error}", path.display()))?;
        listen(&listener, 1).map_err(said)?;
        let link = Arc::new(Self {
            inner: Mutex::default(),
        });
        let serving = Arc::clone(&link);
        std::thread::Builder::new()
            .name("embed".into())
            .spawn(move || {
                while let Ok(host) = accept(&listener) {
                    serving.serve(Arc::new(host), &notes, note);
                }
            })
            .map_err(|error| format!("no thread for the embed: {error}"))?;
        Ok(link)
    }

    fn lock(&self) -> MutexGuard<'_, Inner> {
        // A thread that panicked while holding it left nothing half done that a frame can't overwrite.
        self.inner
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// One host, until it goes: its buffers and the box's size are that connection's.
    fn serve<T>(&self, host: Arc<OwnedFd>, notes: &Sender<T>, note: fn(Heard) -> T) {
        {
            let mut inner = self.lock();
            *inner = Inner {
                socket: Some(Arc::clone(&host)),
                next: inner.next,
                sequence: inner.sequence,
                dropped: inner.dropped,
                ..Inner::default()
            };
        }
        if send(&host, &wire::hello(), SendFlags::NOSIGNAL).is_err() {
            return self.gone(&host);
        }
        let mut packet = [0u8; 256];
        loop {
            match recv(&host, &mut packet[..], RecvFlags::empty()) {
                Ok((0, _)) | Err(_) => break,
                Ok((read, _)) => match wire::from_host(&packet[..read.min(packet.len())]) {
                    Some(FromHost::Configure { width, height }) => {
                        self.lock().size = Some((width, height));
                        if notes.send(note(Heard::Box)).is_err() {
                            break;
                        }
                    }
                    Some(FromHost::Release { buffer }) => {
                        if let Some(slot) =
                            self.lock().slots.iter_mut().find(|slot| slot.id == buffer)
                        {
                            slot.busy = false;
                        }
                    }
                    None => {}
                },
            }
        }
        self.gone(&host);
    }

    fn gone(&self, host: &Arc<OwnedFd>) {
        let mut inner = self.lock();
        if inner
            .socket
            .as_ref()
            .is_some_and(|socket| Arc::ptr_eq(socket, host))
        {
            inner.socket = None;
            inner.size = None;
            inner.slots.clear();
        }
    }

    /// The box's size, when a host is there and has said it.
    pub(crate) fn size(&self) -> Option<(u32, u32)> {
        self.lock().size
    }

    /// The frames left out so far.
    pub(crate) fn dropped(&self) -> u64 {
        self.lock().dropped
    }

    /// Shows `pixels`, `at.width` × `at.height`, at `at` in the box, black round it. False when it was left out: no
    /// host, a box of another size than the frame was made for, or no buffer free.
    pub(crate) fn show(&self, pixels: &Pixels<'_>, at: Fitted) -> bool {
        let mut inner = self.lock();
        let (Some(socket), Some((width, height))) = (inner.socket.clone(), inner.size) else {
            return false;
        };
        let inside = u64::from(at.x) + u64::from(at.width) <= u64::from(width)
            && u64::from(at.y) + u64::from(at.height) <= u64::from(height);
        if !inside || !wire::takes(width, height) || pixels.stride < at.width as usize * 4 {
            return false;
        }
        let Some(index) = inner.free(&socket, width, height) else {
            inner.dropped += 1;
            return false;
        };
        inner.sequence += 1;
        let sequence = inner.sequence;
        let slot = &mut inner.slots[index];
        if slot.write(pixels, at).is_err() {
            return false;
        }
        let message = wire::frame(Frame {
            buffer: slot.id,
            width,
            height,
            sequence,
        });
        let sent = if slot.known {
            send(&socket, &message, SendFlags::NOSIGNAL | SendFlags::DONTWAIT).map(|_| ())
        } else {
            let fds = [slot.file.as_fd()];
            let mut space = [MaybeUninit::uninit(); rustix::cmsg_space!(ScmRights(1))];
            let mut control = SendAncillaryBuffer::new(&mut space);
            control.push(SendAncillaryMessage::ScmRights(&fds));
            sendmsg(
                &socket,
                &[IoSlice::new(&message)],
                &mut control,
                SendFlags::NOSIGNAL | SendFlags::DONTWAIT,
            )
            .map(|_| ())
        };
        match sent {
            Ok(()) => {
                slot.known = true;
                slot.busy = true;
                true
            }
            Err(_) => {
                // The host is busy or gone: this frame is left out, and a host that is gone is noticed by its reader.
                inner.dropped += 1;
                false
            }
        }
    }
}

impl Inner {
    /// A buffer of the box's size that the host doesn't read, made if there is room for one. Ones of another size
    /// that the host has let go are retired on the way.
    fn free(&mut self, socket: &OwnedFd, width: u32, height: u32) -> Option<usize> {
        self.slots.retain(|slot| {
            let stale = !slot.busy && (slot.width, slot.height) != (width, height);
            if stale && slot.known {
                let _ = send(
                    socket,
                    &wire::retire(slot.id),
                    SendFlags::NOSIGNAL | SendFlags::DONTWAIT,
                );
            }
            !stale
        });
        if let Some(index) = self
            .slots
            .iter()
            .position(|slot| !slot.busy && (slot.width, slot.height) == (width, height))
        {
            return Some(index);
        }
        if self.slots.len() >= BUFFERS {
            return None;
        }
        self.next += 1;
        let slot = Slot::new(self.next, width, height).ok()?;
        self.slots.push(slot);
        Some(self.slots.len() - 1)
    }
}
