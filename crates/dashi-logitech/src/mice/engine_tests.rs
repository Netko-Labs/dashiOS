//! The service's side, end to end through the fake 3S: who drives, what a
//! diverted button says and to whom, settings sent again when the mouse
//! wakes, and every button given back when OpenLogi takes over or the
//! service stops.

use std::fs;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde_json::Value;

use super::engine::Mice;
use super::fake::FakeMouse;
use super::link::Link;
use super::settings::Input;
use crate::sysfs::Sysfs;
use crate::sysfs::testing::TempTree;

struct Rig {
    _tree: TempTree,
    fake: FakeMouse,
    mice: Mice,
    buttons: Arc<Mutex<Vec<(String, Value)>>>,
}

/// A 3S on Bluetooth (hidraw4) or behind a Bolt receiver (hidraw2).
fn rig(bolt: bool) -> Rig {
    let tree = TempTree::empty();
    let (node, uevent) = if bolt {
        ("hidraw2", "HID_ID=0003:0000046D:0000C548")
    } else {
        ("hidraw4", "HID_ID=0005:0000046D:0000B034")
    };
    tree.file(&format!("class/hidraw/{node}/device/uevent"), uevent);
    fs::write(
        tree.path
            .join(format!("class/hidraw/{node}/device/report_descriptor")),
        [0x85, 0x11],
    )
    .unwrap();
    let fake = FakeMouse::new(bolt);
    let opened = fake.clone();
    let mice = Mice::new(
        Sysfs::fake(&tree.path),
        Box::new(move |_| Ok(Box::new(opened.clone()) as Box<dyn Link>)),
    );
    let buttons = Arc::new(Mutex::new(Vec::new()));
    let heard = Arc::clone(&buttons);
    mice.on_button(move |owner, json| {
        heard
            .lock()
            .unwrap()
            .push((owner.to_owned(), serde_json::from_str(json).unwrap()));
    });
    Rig {
        _tree: tree,
        fake,
        mice,
        buttons,
    }
}

/// Wait (a second at most) for `done`.
fn until(mut done: impl FnMut() -> bool) {
    let deadline = Instant::now() + Duration::from_secs(1);
    while !done() {
        assert!(Instant::now() < deadline, "timed out");
        std::thread::sleep(Duration::from_millis(2));
    }
}

fn online(rig: &Rig) -> bool {
    rig.mice.json()["mice"]
        .as_array()
        .is_some_and(|m| m.iter().any(|m| m["online"] == true))
}

#[test]
fn nothing_is_opened_until_a_session_asks() {
    let rig = rig(false);
    rig.mice.rescan();
    std::thread::sleep(Duration::from_millis(20));
    assert!(rig.fake.state().requests.is_empty());
    assert_eq!(rig.mice.json()["driver"], "none");
}

#[test]
fn the_gesture_button_reaches_the_driving_session_and_only_it() {
    let rig = rig(false);
    rig.mice.drive(":1.42", "").unwrap();
    until(|| online(&rig));
    let mouse = &rig.mice.json()["mice"][0];
    assert_eq!(
        (mouse["id"].as_str(), mouse["connection"].as_str()),
        (Some("046d:b034"), Some("bluetooth"))
    );
    assert_eq!(mouse["dpi"]["step"], 50);
    rig.fake.send(&[0x11, 0xFF, 0x09, 0x00, 0x00, 0xC3]);
    rig.fake
        .send(&[0x11, 0xFF, 0x09, 0x10, 0x00, 0x00, 0xFF, 0x9C]);
    // The middle button isn't diverted: a press of it is the mouse's, and says nothing here.
    rig.fake
        .send(&[0x11, 0xFF, 0x09, 0x00, 0x00, 0xC3, 0x00, 0x52]);
    rig.fake.send(&[0x11, 0xFF, 0x09, 0x00]);
    until(|| rig.buttons.lock().unwrap().len() >= 3);
    std::thread::sleep(Duration::from_millis(20));
    let heard = rig.buttons.lock().unwrap().clone();
    let phases: Vec<(&str, &str, &str, i64)> = heard
        .iter()
        .map(|(owner, e)| {
            (
                owner.as_str(),
                e["control"].as_str().unwrap(),
                e["phase"].as_str().unwrap(),
                e["dy"].as_i64().unwrap(),
            )
        })
        .collect();
    assert_eq!(
        phases,
        vec![
            (":1.42", "c3", "down", 0),
            (":1.42", "c3", "move", -100),
            (":1.42", "c3", "up", 0)
        ]
    );
    assert_eq!(heard[0].1["action"], "overview");
    assert_eq!(heard[0].1["dpi"], 1000);
}

#[test]
fn settings_go_again_when_the_mouse_wakes_behind_the_receiver() {
    let rig = rig(true);
    rig.mice.drive(":1.42", "").unwrap();
    until(|| online(&rig));
    rig.mice
        .set("046d:b034", &[("dpi".into(), Input::Int(1600))])
        .unwrap();
    until(|| rig.fake.state().dpi == 1600);
    // It slept and forgot: link lost, then back.
    {
        let mut state = rig.fake.state();
        state.dpi = 1000;
        state.reporting.clear();
    }
    rig.fake.send(&[0x10, 0x01, 0x41, 0x10, 0x42, 0x34, 0xB0]);
    rig.fake.send(&[0x10, 0x01, 0x41, 0x10, 0x02, 0x34, 0xB0]);
    until(|| rig.fake.state().dpi == 1600 && !rig.fake.state().reporting.is_empty());
    assert_eq!(rig.fake.state().reporting, vec![(0xC3, 0x33)]);
    // A reconnection on its own (0x1D4B) sends them again too.
    rig.fake.state().dpi = 1000;
    rig.fake.send(&[0x11, 0x01, 0x04, 0x00, 0x01]);
    until(|| rig.fake.state().dpi == 1600);
}

#[test]
fn when_openlogi_runs_dashi_lets_go_and_says_so() {
    let rig = rig(false);
    rig.mice.drive(":1.42", "").unwrap();
    until(|| online(&rig));
    let json = rig.mice.drive(":1.42", "openlogi").unwrap();
    assert_eq!(
        (json["driver"].as_str(), json["drivenBy"].as_str()),
        (Some("other"), Some("openlogi"))
    );
    until(|| rig.fake.state().reporting.contains(&(0xC3, 0x22)));
    until(|| {
        rig.mice.json()["mice"]
            .as_array()
            .is_some_and(Vec::is_empty)
    });
    assert!(
        rig.mice
            .set("046d:b034", &[("dpi".into(), Input::Int(800))])
            .is_err()
    );
    assert!(rig.mice.drive(":1.42", "solaar").is_err());
}

#[test]
fn a_session_that_leaves_takes_the_mice_with_it() {
    let rig = rig(false);
    rig.mice.drive(":1.42", "").unwrap();
    until(|| online(&rig));
    rig.mice.gone(":1.7");
    assert_eq!(rig.mice.json()["driver"], "dashi");
    rig.mice.gone(":1.42");
    assert_eq!(rig.mice.json()["driver"], "none");
    until(|| rig.fake.state().reporting.contains(&(0xC3, 0x22)));
}

#[test]
fn a_service_that_stops_gives_the_buttons_back_first() {
    let rig = rig(false);
    rig.mice.drive(":1.42", "").unwrap();
    until(|| online(&rig));
    assert_eq!(rig.fake.state().reporting, vec![(0xC3, 0x33)]);
    assert!(rig.mice.leave(Duration::from_secs(1)));
    assert_eq!(rig.fake.state().reporting.last(), Some(&(0xC3, 0x22)));
    // The session asks again before the process is gone: too late.
    let asked = rig.fake.state().requests.len();
    assert_eq!(rig.mice.drive(":1.42", "").unwrap()["driver"], "none");
    assert_eq!(rig.fake.state().requests.len(), asked);
}

#[test]
fn easy_switch_goes_to_a_host_the_mouse_has() {
    let rig = rig(false);
    rig.mice.drive(":1.42", "").unwrap();
    until(|| online(&rig));
    assert!(rig.mice.switch_host("046d:b034", 3).is_err());
    rig.mice.switch_host("046d:b034", 1).unwrap();
    until(|| rig.fake.state().host == 1);
}

/// `List()` for the 3S is `data/fixtures/mx-master-3s/list.json`, which the
/// applet SDK's test parses; a change writes it again and fails until committed.
#[test]
fn the_list_is_the_committed_fixture() {
    let rig = rig(false);
    rig.mice.drive(":1.42", "").unwrap();
    until(|| online(&rig));
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../data/fixtures/mx-master-3s/list.json");
    let now = format!(
        "{}\n",
        serde_json::to_string_pretty(&rig.mice.json()).unwrap()
    );
    let committed = fs::read_to_string(&path).unwrap_or_default();
    if committed != now {
        fs::write(&path, &now).unwrap();
        panic!("data/fixtures/mx-master-3s/list.json was out of date: written again, commit it");
    }
}

#[test]
fn a_mouse_asleep_when_dashi_starts_is_found_once_it_wakes() {
    let rig = rig(true);
    rig.fake.state().asleep = true;
    rig.mice.drive(":1.7", "").unwrap();
    until(|| !rig.fake.state().requests.is_empty());
    assert!(rig.fake.state().reporting.is_empty());
    // It wakes without a word Dashi can hear.
    rig.fake.state().asleep = false;
    until(|| !rig.fake.state().reporting.is_empty());
    until(|| rig.mice.json()["mice"][0]["online"] == true);
}
