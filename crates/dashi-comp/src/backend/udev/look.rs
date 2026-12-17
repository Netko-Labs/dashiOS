//! A look at a sleeping GPU's connectors, on a probe's thread, through DRM
//! alone: its node is opened (the call that hangs on a card that fell off
//! the bus), each connector is probed (sysfs keeps only the kernel's last
//! probe, `unknown` before the first), and the node is closed. No GBM and no
//! EGL: the card's userspace driver never loads for a look, so nothing of it
//! is left open after. NVIDIA's, once loaded, keeps its /dev/nvidia* fds
//! for the life of the process, eglTerminate or not (D1400).

use std::{
    fs::{File, OpenOptions},
    io,
    os::{
        fd::{AsFd, BorrowedFd},
        unix::fs::OpenOptionsExt,
    },
    path::Path,
};

use smithay::reexports::drm::{
    self,
    control::{Device as _, connector},
};

/// A card's node, open for a look.
struct Node(File);

impl AsFd for Node {
    fn as_fd(&self) -> BorrowedFd<'_> {
        self.0.as_fd()
    }
}

impl drm::Device for Node {}
impl drm::control::Device for Node {}

/// Open `path` as the seat would (read-write, no controlling terminal,
/// non-blocking), say whether a screen is connected to it, and close it. An
/// error is the open's: cardwire refused it, or the card is gone. Blocking:
/// a probe's thread only.
pub(super) fn look(path: &Path) -> io::Result<bool> {
    let node = Node(
        OpenOptions::new()
            .read(true)
            .write(true)
            .custom_flags(libc::O_NOCTTY | libc::O_NONBLOCK)
            .open(path)?,
    );
    Ok(screen_connected(&node))
}

/// Whether any connector has a screen, each probed as a compositor's scan
/// does (the kernel probes only for the DRM master, which the first opener
/// of a card nobody drives is; otherwise it answers from its last probe). A
/// card that can't list its connectors (no display engine) has none.
fn screen_connected(node: &Node) -> bool {
    let Ok(resources) = node.resource_handles() else {
        return false;
    };
    resources.connectors().iter().any(|&handle| {
        node.get_connector(handle, true)
            .is_ok_and(|info| info.state() == connector::State::Connected)
    })
}

#[cfg(test)]
#[allow(clippy::disallowed_methods, reason = "tests write a stand-in node")]
mod tests {
    use super::super::fds::{Nodes, open_on};
    use super::*;

    #[test]
    fn a_look_leaves_no_fd_open() {
        let dir = tempfile::tempdir().expect("a temporary directory");
        let dir = std::fs::canonicalize(dir.path()).expect("its real path");
        // Not a DRM node: it opens, and listing its connectors fails.
        let path = dir.join("card9");
        std::fs::write(&path, b"").expect("a stand-in for a card's node");
        let nodes = Nodes {
            paths: vec![path.clone()],
            nvidia: false,
        };
        assert_eq!(look(&path).ok(), Some(false));
        assert_eq!(open_on(Path::new("/proc/self/fd"), &nodes), Vec::new());
        assert!(look(&dir.join("gone")).is_err());
    }

    /// A look at a real card's connectors (the VM's), leaving no fd on it:
    /// `DASHI_LOOK_CARD=/dev/dri/card0`, and `DASHI_LOOK_SCREEN=true` or
    /// `false` for what it should find.
    #[test]
    #[ignore = "needs a real card, named by DASHI_LOOK_CARD"]
    fn a_look_reads_a_real_cards_connectors() {
        let Some(card) = std::env::var_os("DASHI_LOOK_CARD") else {
            return;
        };
        let path = Path::new(&card);
        let nodes = Nodes {
            paths: vec![path.to_owned()],
            nvidia: false,
        };
        let fd_dir = Path::new("/proc/self/fd");
        let before = open_on(fd_dir, &nodes).len();
        let screen = look(path).expect("the card opens");
        assert_eq!(open_on(fd_dir, &nodes).len(), before);
        println!(
            "{}: screen {screen}, {before} fd open on it",
            path.display()
        );
        if let Ok(expected) = std::env::var("DASHI_LOOK_SCREEN") {
            assert_eq!(screen.to_string(), expected);
        }
    }
}
