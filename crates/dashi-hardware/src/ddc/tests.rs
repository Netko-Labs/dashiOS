//! The monitors, end to end against fake ones: the recorded XG27JCEG, a
//! silent monitor, a plug and unplug, coalesced writes, and the codes that
//! are never written.

use std::collections::BTreeMap;
use std::io;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

use super::super::edid;
use super::super::fake::{FakeMonitor, parse_recording};
use super::super::link::Link;
use super::super::packet::SET_VCP;
use super::Monitors;
use crate::sysfs::Sysfs;
use crate::sysfs::testing::TempTree;

fn no_wait(_: Duration) {}

fn settle(monitors: &Monitors) {
    let start = Instant::now();
    while !monitors.settled() {
        assert!(
            start.elapsed() < Duration::from_secs(2),
            "the monitors settle"
        );
        std::thread::sleep(Duration::from_millis(1));
    }
}

/// Each bus's log of the Sets its fake monitor was sent.
type SetLogs = Arc<Mutex<BTreeMap<u32, Arc<Mutex<Vec<(u8, u16)>>>>>>;

/// Every fake opened, by bus, with its log of Sets; and how many opens.
#[derive(Clone, Default)]
struct Opened {
    sets: SetLogs,
    count: Arc<AtomicUsize>,
    gate: Option<Gate>,
}

/// Holds each Set until the test lets it through.
#[derive(Clone, Default)]
struct Gate(Arc<(Mutex<(u32, u32)>, Condvar)>);

impl Gate {
    /// Let one Set through.
    fn pass(&self) {
        let (state, wake) = &*self.0;
        state.lock().expect("test: gate").0 += 1;
        wake.notify_all();
    }
    /// Wait until a Set waits at the gate (the writer is mid-write).
    fn until_waiting(&self) {
        let (state, wake) = &*self.0;
        let mut state = state.lock().expect("test: gate");
        while state.1 == 0 {
            state = wake.wait(state).expect("test: gate");
        }
    }
    fn wait(&self) {
        let (state, wake) = &*self.0;
        let mut state = state.lock().expect("test: gate");
        state.1 += 1;
        wake.notify_all();
        while state.0 == 0 {
            state = wake.wait(state).expect("test: gate");
        }
        state.0 -= 1;
        state.1 -= 1;
    }
}

struct Gated(FakeMonitor, Gate);

impl Link for Gated {
    fn write(&mut self, frame: &[u8]) -> io::Result<()> {
        if frame.get(2) == Some(&SET_VCP) {
            self.1.wait();
        }
        self.0.write(frame)
    }
    fn read(&mut self, reply: &mut [u8]) -> io::Result<usize> {
        self.0.read(reply)
    }
}

fn monitors(tree: &TempTree, opened: &Opened) -> Monitors {
    let root = tree.path.clone();
    let opened = opened.clone();
    Monitors::new(
        Sysfs::fake(&tree.path),
        Box::new(move |n| {
            opened.count.fetch_add(1, Ordering::SeqCst);
            let text = std::fs::read_to_string(root.join(format!("dashi-ddc/i2c-{n}.txt")))?;
            let fake = FakeMonitor::new(parse_recording(&text));
            opened
                .sets
                .lock()
                .expect("test: opened")
                .insert(n, Arc::clone(&fake.sets));
            Ok(match &opened.gate {
                Some(gate) => Box::new(Gated(fake, gate.clone())) as Box<dyn Link>,
                None => Box::new(fake) as Box<dyn Link>,
            })
        }),
        no_wait,
    )
}

fn sets(opened: &Opened, bus: u32) -> Vec<(u8, u16)> {
    let all = opened.sets.lock().expect("test: opened");
    all.get(&bus)
        .map(|log| log.lock().expect("test: log").clone())
        .unwrap_or_default()
}

#[test]
fn reads_the_recorded_monitor_and_never_the_panel() {
    let tree = TempTree::fixture("xg27jceg");
    std::fs::copy(
        tree.path.join("dashi-ddc/i2c-15.txt"),
        tree.path.join("dashi-ddc/i2c-3.txt"),
    )
    .expect("test: a recording for the panel's bus");
    let opened = Opened::default();
    let monitors = monitors(&tree, &opened);
    monitors.rescan();
    settle(&monitors);
    let json = monitors.json();
    let displays = json["displays"].as_array().expect("test: a list");
    assert_eq!(displays.len(), 1);
    let monitor = &displays[0];
    assert_eq!(monitor["connector"], "DP-2");
    assert_eq!(
        (monitor["make"].as_str(), monitor["model"].as_str()),
        (Some("ASUS"), Some("XG27JCEG"))
    );
    assert_eq!(monitor["ddc"], "ready");
    let controls = &monitor["controls"];
    assert_eq!(
        controls["brightness"],
        serde_json::json!({"value": 100, "min": 0, "max": 100})
    );
    assert_eq!(controls["contrast"]["value"], 80);
    assert_eq!(controls["volume"]["value"], 50);
    assert_eq!(
        controls["input"],
        serde_json::json!({"value": 26, "choices": [0x11, 0x12, 0x0F, 0x1A]})
    );
    assert_eq!(
        controls["colour-preset"]["choices"]
            .as_array()
            .map(Vec::len),
        Some(8)
    );
    assert!(controls.get("mute").is_none(), "not offered, not shown");
    assert_eq!(
        opened.count.load(Ordering::SeqCst),
        1,
        "only the monitor's bus was opened"
    );
    assert!(sets(&opened, 15).is_empty(), "asking writes nothing");
    let fixture = std::fs::read(tree.path.join("class/drm/card1-DP-2/edid")).expect("test: edid");
    assert_eq!(fixture, edid::synthetic("AUS", "XG27JCEG"));
}

#[test]
fn writes_clamped_and_checked_values_and_reads_them_back() {
    let tree = TempTree::fixture("xg27jceg");
    let opened = Opened::default();
    let monitors = monitors(&tree, &opened);
    monitors.rescan();
    settle(&monitors);
    let shown = monitors
        .set("DP-2", &[("brightness".into(), 140)])
        .expect("test: a set");
    assert_eq!(shown["controls"]["brightness"]["value"], 100);
    // Written before the next: two waiting at once would go as one, the newest.
    settle(&monitors);
    monitors
        .set("DP-2", &[("brightness".into(), 35), ("input".into(), 0x0F)])
        .expect("test: a set");
    settle(&monitors);
    assert_eq!(
        sets(&opened, 15),
        vec![(0x10, 100), (0x10, 35), (0x60, 0x0F)]
    );
    assert_eq!(
        monitors.json()["displays"][0]["controls"]["brightness"]["value"],
        35
    );
    assert!(
        monitors.set("DP-2", &[("input".into(), 0x10)]).is_err(),
        "not one of its inputs"
    );
    assert!(
        monitors.set("DP-2", &[("mute".into(), 1)]).is_err(),
        "not offered"
    );
    for name in ["power", "factory-reset", "save", "d6", "0x10"] {
        assert!(monitors.set("DP-2", &[(name.into(), 1)]).is_err(), "{name}");
    }
    assert!(monitors.set("eDP-1", &[("brightness".into(), 1)]).is_err());
}

#[test]
fn a_dragged_slider_leaves_only_its_newest_value_waiting() {
    let tree = TempTree::fixture("xg27jceg");
    let gate = Gate::default();
    let opened = Opened {
        gate: Some(gate.clone()),
        ..Opened::default()
    };
    let monitors = monitors(&tree, &opened);
    monitors.rescan();
    settle(&monitors);
    monitors
        .set("DP-2", &[("brightness".into(), 10)])
        .expect("test: a set");
    // The writer holds 10, mid-write, while the slider moves on.
    gate.until_waiting();
    for level in [20, 30, 40, 50] {
        monitors
            .set("DP-2", &[("brightness".into(), level)])
            .expect("test: a set");
    }
    gate.pass();
    gate.pass();
    settle(&monitors);
    assert_eq!(sets(&opened, 15), vec![(0x10, 10), (0x10, 50)]);
}

#[test]
fn a_silent_monitor_is_asked_once_per_plug_in() {
    let tree = TempTree::fixture("xg27jceg");
    std::fs::remove_file(tree.path.join("dashi-ddc/i2c-15.txt")).expect("test: no recording");
    let opened = Opened::default();
    let monitors = monitors(&tree, &opened);
    monitors.rescan();
    settle(&monitors);
    assert_eq!(monitors.json()["displays"][0]["ddc"], "none");
    monitors.rescan();
    monitors.rescan();
    settle(&monitors);
    assert_eq!(opened.count.load(Ordering::SeqCst), 1);
    tree.file("class/drm/card1-DP-2/status", "disconnected");
    monitors.rescan();
    assert_eq!(
        monitors.json()["displays"].as_array().map(Vec::len),
        Some(0)
    );
    tree.file("class/drm/card1-DP-2/status", "connected");
    monitors.rescan();
    settle(&monitors);
    assert_eq!(
        opened.count.load(Ordering::SeqCst),
        2,
        "plugged in again: asked again"
    );
}
