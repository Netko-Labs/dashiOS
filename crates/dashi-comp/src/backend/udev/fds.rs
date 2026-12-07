//! What dashi-comp still has open on a GPU it doesn't draw with: the card's
//! DRM nodes and, when its driver is NVIDIA's, /dev/nvidia* (NVIDIA's EGL and
//! GBM libraries open their own and keep them after eglTerminate). One may be
//! enough to keep the card awake, so the log names each: after a card is let
//! go, after a look that left it asleep, and at start for the ones never
//! probed (D1401). Read from /proc/self/fd, on a thread of its own.

use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
};

use super::holds::DRM_SYSFS;
use super::*;

/// A card's device nodes, as /proc/self/fd's links name them.
#[derive(Debug, Default, PartialEq, Eq)]
pub(super) struct Nodes {
    /// Its card and render nodes (`/dev/dri/card0`, `/dev/dri/renderD129`).
    pub(super) paths: Vec<PathBuf>,
    /// Its driver is NVIDIA's, and the GPU that draws isn't: `/dev/nvidia*` count too.
    pub(super) nvidia: bool,
}

/// `card`'s nodes, from sysfs (`<drm>/card0/device/drm/renderD129`, and the
/// driver its `device/driver` links to).
pub(super) fn nodes_of(drm: &Path, card: &str) -> Nodes {
    let device = drm.join(card).join("device");
    let dri = Path::new("/dev/dri");
    let mut paths = vec![dri.join(card)];
    if let Ok(entries) = fs::read_dir(device.join("drm")) {
        let mut renders: Vec<PathBuf> = entries
            .flatten()
            .filter_map(|entry| {
                let name = entry.file_name().into_string().ok()?;
                name.starts_with("renderD").then(|| dri.join(name))
            })
            .collect();
        renders.sort();
        paths.extend(renders);
    }
    Nodes {
        paths,
        nvidia: is_nvidia(&device),
    }
}

/// Whether a sysfs device is bound to NVIDIA's driver.
fn is_nvidia(device: &Path) -> bool {
    fs::read_link(device.join("driver"))
        .is_ok_and(|driver| driver.file_name().is_some_and(|name| name == "nvidia"))
}

/// The fds in `fd_dir` (`/proc/self/fd`) open on `nodes`, and where each points.
pub(super) fn open_on(fd_dir: &Path, nodes: &Nodes) -> Vec<(u32, PathBuf)> {
    let Ok(entries) = fs::read_dir(fd_dir) else {
        return Vec::new();
    };
    let mut open: Vec<(u32, PathBuf)> = entries
        .flatten()
        .filter_map(|entry| {
            let fd = entry.file_name().to_str()?.parse().ok()?;
            let target = fs::read_link(entry.path()).ok()?;
            let nvidia = nodes.nvidia
                && target
                    .to_str()
                    .is_some_and(|t| t.starts_with("/dev/nvidia"));
            (nvidia || nodes.paths.contains(&target)).then_some((fd, target))
        })
        .collect();
    open.sort();
    open
}

/// `/dev/nvidia0 ×12, /dev/nvidiactl ×4`: each node once, with its count.
pub(super) fn counted(open: &[(u32, PathBuf)]) -> String {
    let mut counts: BTreeMap<&Path, usize> = BTreeMap::new();
    for (_, path) in open {
        *counts.entry(path).or_default() += 1;
    }
    let each: Vec<String> = counts
        .iter()
        .map(|(path, count)| format!("{} ×{count}", path.display()))
        .collect();
    each.join(", ")
}

/// Log, from a thread, what this process still has open on each of `cards`
/// (GPUs it doesn't draw with); `after` says what just happened to them.
pub(super) fn report(state: &mut Dashi, cards: Vec<String>, after: &'static str) {
    let Some(drawing) = with_udev(state, |_, data| data.primary_gpu.to_string()) else {
        return;
    };
    if cards.is_empty() {
        return;
    }
    let spawned = std::thread::Builder::new()
        .name("dashi-gpu-fds".into())
        .spawn(move || {
            let drm = Path::new(DRM_SYSFS);
            let drawing_nvidia = is_nvidia(&drm.join(&drawing).join("device"));
            for card in cards {
                let mut nodes = nodes_of(drm, &card);
                nodes.nvidia &= !drawing_nvidia;
                let open = open_on(Path::new("/proc/self/fd"), &nodes);
                if open.is_empty() {
                    tracing::info!(card, after, "no fd left open on a GPU we don't draw with");
                } else {
                    tracing::warn!(
                        card,
                        after,
                        open = counted(&open),
                        "fds still open on a GPU we don't draw with: they may keep it awake \
                         (NVIDIA's EGL and GBM keep theirs once loaded)"
                    );
                }
            }
        });
    if let Err(error) = spawned {
        tracing::warn!(%error, "no thread to list a GPU's open fds");
    }
}

#[cfg(test)]
#[allow(
    clippy::disallowed_methods,
    reason = "tests write sysfs and fd fixtures"
)]
mod tests {
    use super::*;
    use std::os::unix::fs::symlink;

    #[test]
    fn fds_on_a_cards_node_are_counted_until_they_close() {
        let dir = tempfile::tempdir().expect("a temporary directory");
        let dir = fs::canonicalize(dir.path()).expect("its real path");
        let path = dir.join("card9");
        fs::write(&path, b"").expect("a stand-in for a card's node");
        let nodes = Nodes {
            paths: vec![path.clone()],
            nvidia: false,
        };
        let fd_dir = Path::new("/proc/self/fd");
        assert_eq!(open_on(fd_dir, &nodes), Vec::new());
        let first = fs::File::open(&path).expect("opened");
        let second = fs::File::open(&path).expect("opened again");
        let open = open_on(fd_dir, &nodes);
        assert_eq!(open.len(), 2);
        assert_eq!(counted(&open), format!("{} ×2", path.display()));
        drop((first, second));
        assert_eq!(open_on(fd_dir, &nodes), Vec::new());
    }

    #[test]
    fn nvidias_own_nodes_count_only_for_a_card_on_nvidias_driver() {
        let fds = tempfile::tempdir().expect("a temporary directory");
        for (fd, target) in [
            ("5", "/dev/nvidia0"),
            ("6", "/dev/nvidiactl"),
            ("7", "/dev/dri/card0"),
            ("8", "/dev/dri/renderD129"),
            ("9", "/dev/dri/card1"),
            ("10", "/dev/nvidia0"),
            ("socket", "/dev/nvidia1"),
        ] {
            symlink(target, fds.path().join(fd)).expect("a stand-in fd");
        }
        let mut nodes = Nodes {
            paths: vec!["/dev/dri/card0".into(), "/dev/dri/renderD129".into()],
            nvidia: true,
        };
        let open = open_on(fds.path(), &nodes);
        let numbers: Vec<u32> = open.iter().map(|(fd, _)| *fd).collect();
        assert_eq!(numbers, [5, 6, 7, 8, 10]);
        assert_eq!(
            counted(&open),
            "/dev/dri/card0 ×1, /dev/dri/renderD129 ×1, /dev/nvidia0 ×2, /dev/nvidiactl ×1"
        );
        nodes.nvidia = false;
        assert_eq!(open_on(fds.path(), &nodes).len(), 2);
    }

    #[test]
    fn a_cards_nodes_come_from_sysfs() {
        let drm = tempfile::tempdir().expect("a temporary directory");
        let device = drm.path().join("card0/device");
        fs::create_dir_all(device.join("drm/renderD129")).expect("a render node");
        fs::create_dir_all(device.join("drm/card0")).expect("its card node");
        symlink("../../../bus/pci/drivers/nvidia", device.join("driver")).expect("its driver");
        assert_eq!(
            nodes_of(drm.path(), "card0"),
            Nodes {
                paths: vec!["/dev/dri/card0".into(), "/dev/dri/renderD129".into()],
                nvidia: true,
            }
        );
        // Not in sysfs (gone): its card node alone, and no driver.
        assert_eq!(
            nodes_of(drm.path(), "card3"),
            Nodes {
                paths: vec!["/dev/dri/card3".into()],
                nvidia: false,
            }
        );
    }
}
