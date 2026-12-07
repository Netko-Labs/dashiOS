//! The graphics card on the PCI bus, for the shutdown step that switches it
//! off (card_switch.rs): its functions (the GPU and what shares its slot,
//! its HDMI audio), their device nodes, and the processes holding any of
//! them or any of NVIDIA's nodes, which NVIDIA's driver waits for.

use std::fs;
use std::path::Path;

use crate::sysfs::{Sysfs, list_dir, read_trimmed};

const DEVICES: &str = "bus/pci/devices";
const NVIDIA: &str = "0x10de";

/// What a function's device nodes are called under `/dev/snd`.
const SOUND_NODES: [&str; 4] = ["controlC", "pcmC", "hwC", "midiC"];

/// The card's PCI functions, in the order they are removed (the GPU last),
/// and the names of their nodes (`card1`, `renderD129`, `controlC1`, …).
#[derive(Debug, PartialEq)]
pub(super) struct Card {
    pub(super) functions: Vec<String>,
    nodes: Vec<String>,
}

/// The graphics card: a display function (PCI class 0x03) that NVIDIA made
/// or that says it isn't the boot display. `None` when none is on the bus
/// (switched off already); an error when two are, since which one the
/// firmware means can't be told.
pub(super) fn find(sysfs: &Sysfs) -> Result<Option<Card>, String> {
    let all = sysfs.list(DEVICES);
    let gpus: Vec<&String> = all
        .iter()
        .filter(|address| is_card(sysfs, address))
        .collect();
    let gpu = match gpus.as_slice() {
        [] => return Ok(None),
        [one] => (*one).clone(),
        _ => {
            let names: Vec<&str> = gpus.iter().map(|address| address.as_str()).collect();
            return Err(format!("two graphics cards ({})", names.join(", ")));
        }
    };
    // The slot is the address less its function: 0000:64:00.
    let slot = |address: &str| address.rsplit_once('.').map(|(slot, _)| slot.to_owned());
    let mut functions: Vec<String> = all
        .iter()
        .filter(|address| **address != gpu && slot(address) == slot(&gpu))
        .cloned()
        .collect();
    functions.push(gpu);
    let nodes = functions.iter().flat_map(|f| nodes_of(sysfs, f)).collect();
    Ok(Some(Card { functions, nodes }))
}

/// The file that removes a function from the bus, unbinding its driver.
pub(super) fn remove_file(function: &str) -> String {
    format!("{DEVICES}/{function}/remove")
}

fn is_card(sysfs: &Sysfs, address: &str) -> bool {
    let read = |file: &str| sysfs.read(&format!("{DEVICES}/{address}/{file}"));
    let display = read("class").is_some_and(|class| class.starts_with("0x03"));
    display
        && (read("vendor").as_deref() == Some(NVIDIA) || read("boot_vga").as_deref() == Some("0"))
}

/// A function's nodes: its DRM card and render nodes, and its sound card's.
fn nodes_of(sysfs: &Sysfs, function: &str) -> Vec<String> {
    let dir = format!("{DEVICES}/{function}");
    let mut nodes: Vec<String> = sysfs
        .list(&format!("{dir}/drm"))
        .into_iter()
        .filter(|name| name.starts_with("card") || name.starts_with("renderD"))
        .collect();
    for card in sysfs.list(&format!("{dir}/sound")) {
        let names = sysfs.list(&format!("{dir}/sound/{card}"));
        nodes.extend(
            names
                .into_iter()
                .filter(|name| SOUND_NODES.iter().any(|prefix| name.starts_with(prefix))),
        );
    }
    nodes
}

impl Card {
    /// Whether an open file (its path as /proc shows it) keeps the card: one
    /// of its nodes, or any of NVIDIA's (`/dev/nvidia0`, `-ctl`, `-uvm`,
    /// `-modeset`), whose users NVIDIA's driver waits for.
    fn holds(&self, path: &str) -> bool {
        if path.starts_with("/dev/nvidia") {
            return true;
        }
        let name = path
            .strip_prefix("/dev/dri/")
            .or_else(|| path.strip_prefix("/dev/snd/"));
        name.is_some_and(|name| self.nodes.iter().any(|node| node == name))
    }

    /// The processes holding the card, by name: an open file or a mapping
    /// of one of its nodes. Reading another user's needs `CAP_SYS_PTRACE`.
    pub(super) fn holders(&self, proc_root: &Path) -> Vec<String> {
        let mut names: Vec<String> = Vec::new();
        for pid in list_dir(proc_root) {
            if pid.parse::<u32>().is_err() {
                continue;
            }
            let dir = proc_root.join(&pid);
            let by_file = list_dir(&dir.join("fd")).into_iter().any(|fd| {
                fs::read_link(dir.join("fd").join(fd))
                    .is_ok_and(|target| target.to_str().is_some_and(|path| self.holds(path)))
            });
            let by_map = || {
                fs::read_to_string(dir.join("maps")).is_ok_and(|maps| {
                    maps.lines().any(|line| {
                        line.split_whitespace()
                            .nth(5)
                            .is_some_and(|path| self.holds(path))
                    })
                })
            };
            if by_file || by_map() {
                let name =
                    read_trimmed(&dir.join("comm")).unwrap_or_else(|| format!("process {pid}"));
                if !names.contains(&name) {
                    names.push(name);
                }
            }
        }
        names
    }
}
