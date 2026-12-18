//! The remote's voice, taken from BlueZ for this service alone (decisions.md D1731). The buttons and touch come as
//! signals on the system bus; the voice does not: `AcquireNotify` hands over a socket that carries its reports, and
//! while it is held BlueZ refuses anyone else's `StartNotify` on it.

use std::collections::HashMap;
use std::sync::mpsc::Sender;

use zbus::blocking::{Connection, Proxy};
use zbus::zvariant::Value;

use crate::Event;
use crate::bluez::{BLUEZ, CHARACTERISTIC, Heard};

/// BlueZ makes the socket non-blocking; its thread waits on it.
fn blocking(socket: &std::os::fd::OwnedFd) -> zbus::Result<()> {
    use std::os::fd::AsRawFd;
    let fd = socket.as_raw_fd();
    // SAFETY: `fd` is open, owned by `socket` for the length of both calls; F_GETFL and F_SETFL touch only its flags.
    let done = unsafe {
        let flags = libc::fcntl(fd, libc::F_GETFL);
        flags >= 0 && libc::fcntl(fd, libc::F_SETFL, flags & !libc::O_NONBLOCK) == 0
    };
    match done {
        true => Ok(()),
        false => Err(zbus::Error::InputOutput(
            std::io::Error::last_os_error().into(),
        )),
    }
}

/// Take the voice's notifications for this service alone. A signal on the system bus may be heard by any process on
/// it; a socket BlueZ hands over is this service's, and while it holds it BlueZ refuses everyone else's `StartNotify`
/// (decisions.md D1731). Each read is one report; the thread ends when the link does.
pub(crate) fn acquire(
    connection: &Connection,
    report: &str,
    signals: Sender<Event>,
) -> zbus::Result<()> {
    let no_options: HashMap<&str, Value<'_>> = HashMap::new();
    let (socket, _mtu): (zbus::zvariant::OwnedFd, u16) =
        Proxy::new(connection, BLUEZ, report.to_owned(), CHARACTERISTIC)?
            .call("AcquireNotify", &(no_options,))?;
    let socket = std::os::fd::OwnedFd::from(socket);
    blocking(&socket)?;
    let mut socket = std::fs::File::from(socket);
    let path = report.to_owned();
    std::thread::spawn(move || {
        let mut buffer = [0; 512];
        loop {
            let length = match std::io::Read::read(&mut socket, &mut buffer) {
                Ok(0) => return,
                Ok(length) => length,
                Err(error) => return eprintln!("the remote's voice stopped: {error}"),
            };
            let heard = Heard::acquired(path.clone(), buffer[..length].to_vec());
            if signals.send(Event::Heard(heard)).is_err() {
                return;
            }
        }
    });
    Ok(())
}
