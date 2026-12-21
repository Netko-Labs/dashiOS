//! The protocol from documented bytes: the 3S's recorded replies (OpenLogi's
//! fixtures/devices/mx-master-3s-001) decoded, and the requests Dashi sends
//! for them; then probing and setting the fake 3S.

use super::caps::{self, Control, Dpi, GESTURE_BUTTON};
use super::device::probe;
use super::events::{self, Event};
use super::fake::FakeMouse;
use super::features::{Call, Feature};
use super::report::{DIRECT, Report};
use super::session::Session;
use super::settings::{self, Input, MouseSettings};
use super::{apply, store};

fn hex(text: &str) -> Vec<u8> {
    (0..text.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&text[i..i + 2], 16).unwrap())
        .collect()
}

fn params(text: &str) -> [u8; 16] {
    Report::parse(&hex(text)).unwrap().params
}

#[test]
fn the_recorded_requests_are_the_ones_dashi_frames() {
    // Root.GetFeature(0x1B04) and Controls.GetCidInfo(5), as recorded (software id aside).
    let get = Call::new(Feature::Root, 0, &[0x1B, 0x04])
        .unwrap()
        .frame(DIRECT, 0);
    assert_eq!(
        hex("11ff000b1b040000000000000000000000000000"),
        get.to_vec()
    );
    let info = Call::new(Feature::Controls, 1, &[5])
        .unwrap()
        .frame(DIRECT, 9);
    assert_eq!(
        hex("11ff091b05000000000000000000000000000000"),
        info.to_vec()
    );
}

#[test]
fn the_3s_controls_decode_as_recorded() {
    let gesture = Control::from_reply(&params("11ff091000c300a9310002030500000000000000"));
    assert_eq!(
        gesture,
        Control {
            cid: GESTURE_BUTTON,
            divertable: true,
            raw_xy: true
        }
    );
    assert!(gesture.settable());
    let left = Control::from_reply(&params("11ff091000500038010001010400000000000000"));
    assert!(!left.divertable && !left.settable());
    let virtual_gesture = Control::from_reply(&params("11ff091000d700b4a00003000300000000000000"));
    assert!(virtual_gesture.divertable && virtual_gesture.raw_xy);
}

#[test]
fn the_3s_dpi_list_is_every_fifty_from_200_to_8000() {
    let list = params("11ff0d100000c8e0321f40000000000000000000");
    let choices = caps::dpi_list(&list[1..]);
    assert_eq!(
        (choices.first(), choices.last(), choices.len()),
        (Some(&200), Some(&8000), 157)
    );
    let dpi = Dpi {
        value: 1000,
        choices,
    };
    assert_eq!(
        (dpi.nearest(1612), dpi.nearest(10), dpi.nearest(99_999)),
        (1600, 200, 8000)
    );
    // A range marker with nothing before it is refused.
    assert!(caps::dpi_list(&[0xE0, 0x32, 0x1F, 0x40]).is_empty());
}

#[test]
fn the_3s_wheel_and_battery_decode_as_recorded() {
    let shift =
        caps::SmartShift::from_reply(&params("11ff0e00020a0a00000000000000000000000000"), false);
    assert_eq!((shift.free_spin, shift.threshold), (false, 10));
    let battery = caps::Battery::unified(&params("11ff08102d040000000000000000000000000000"));
    assert_eq!((battery.percent, battery.charging), (Some(45), false));
    let wheel = caps::Wheel::from_reply(&params("11ff0f1000000000000000000000000000000000"));
    assert!(!wheel.hi_res() && !wheel.inverted());
}

#[test]
fn the_fake_3s_probes_as_recorded() {
    let fake = FakeMouse::new(false);
    let mut session = Session::new(Box::new(fake.clone()));
    let mouse = probe(&mut session, DIRECT).unwrap().unwrap();
    assert_eq!(mouse.name, "MX Master 3S");
    assert_eq!(mouse.index(Feature::Controls), 9);
    assert_eq!(mouse.index(Feature::Dpi), 0x0D);
    assert_eq!(mouse.index(Feature::SmartShiftEnhanced), 0);
    let caps = &mouse.caps;
    assert_eq!(caps.dpi.as_ref().map(|d| d.value), Some(1000));
    assert_eq!(caps.controls.len(), 8);
    assert_eq!(
        caps.hosts.as_ref().map(|h| (h.count, h.current)),
        Some((3, 0))
    );
    assert_eq!(
        caps.hosts.as_ref().map(|h| h.paired.clone()),
        Some(vec![Some(true), Some(false), Some(false)])
    );
    assert_eq!(caps.battery.and_then(|b| b.percent), Some(45));
}

#[test]
fn by_default_only_the_gesture_button_is_diverted_with_its_movement() {
    let fake = FakeMouse::new(false);
    let mut session = Session::new(Box::new(fake.clone()));
    let mut mouse = probe(&mut session, DIRECT).unwrap().unwrap();
    let diverted = apply::apply(
        &mut session,
        &mut mouse,
        &MouseSettings::default(),
        &Default::default(),
    );
    assert_eq!(
        diverted.buttons.iter().copied().collect::<Vec<_>>(),
        vec![GESTURE_BUTTON]
    );
    let state = fake.state();
    // Divert and raw XY, each with its valid bit; nothing else written.
    assert_eq!(state.reporting, vec![(GESTURE_BUTTON, 0x33)]);
    assert_eq!(
        (state.dpi, state.smart_shift, state.wheel, state.thumb),
        (1000, [2, 10], [0, 0, 0], 0)
    );
}

#[test]
fn settings_are_sent_and_a_button_given_back_is_undiverted() {
    let fake = FakeMouse::new(false);
    let mut session = Session::new(Box::new(fake.clone()));
    let mut mouse = probe(&mut session, DIRECT).unwrap().unwrap();
    let mut settings = MouseSettings::default();
    for (key, input) in [
        ("dpi", Input::Int(1612)),
        ("smartShift", Input::Int(20)),
        ("invertScroll", Input::Bool(true)),
        ("invertThumbWheel", Input::Bool(true)),
    ] {
        settings::put(&mut settings, &mouse.caps, key, &input).unwrap();
    }
    settings::put_button(&mut settings, &mouse.caps, "53", "desktop-previous").unwrap();
    let first = apply::apply(&mut session, &mut mouse, &settings, &Default::default());
    settings::put_button(&mut settings, &mouse.caps, "c3", "native").unwrap();
    apply::apply(&mut session, &mut mouse, &settings, &first);
    let state = fake.state();
    assert_eq!(
        (state.dpi, state.smart_shift[1], state.wheel[0], state.thumb),
        (1600, 20, 0x04, 1)
    );
    // Back: diverted plain; the gesture button: diverted, then given back with its movement.
    assert!(state.reporting.contains(&(0x53, 0x03)));
    assert!(state.reporting.contains(&(GESTURE_BUTTON, 0x22)));
}

#[test]
fn a_setting_or_action_the_mouse_cannot_take_is_refused() {
    let fake = FakeMouse::new(false);
    let mut session = Session::new(Box::new(fake));
    let mouse = probe(&mut session, DIRECT).unwrap().unwrap();
    let mut settings = MouseSettings::default();
    let caps = &mouse.caps;
    assert!(settings::put(&mut settings, caps, "dpi", &Input::Bool(true)).is_err());
    assert!(settings::put(&mut settings, caps, "reportRate", &Input::Int(1)).is_err());
    assert!(settings::put_button(&mut settings, caps, "50", "overview").is_err());
    assert!(settings::put_button(&mut settings, caps, "ff", "overview").is_err());
    assert!(settings::put_button(&mut settings, caps, "c3", "rm -rf").is_err());
    assert!(settings::put_button(&mut settings, caps, "c3", "shortcut:ctrl+shift+z").is_ok());
    settings::put(&mut settings, caps, "smartShift", &Input::Int(9000)).unwrap();
    assert_eq!(settings.smart_shift, Some(254));
}

#[test]
fn held_buttons_become_presses_and_movement() {
    let fake = FakeMouse::new(false);
    let mut session = Session::new(Box::new(fake));
    let mouse = probe(&mut session, DIRECT).unwrap().unwrap();
    let held = Report::parse(&hex("11ff090000c3000000000000000000000000000000")).unwrap();
    assert_eq!(
        events::decode(&mouse, &held),
        Some(Event::Held(vec![GESTURE_BUTTON]))
    );
    let moved = Report::parse(&hex("11ff09100005fff6000000000000000000000000")).unwrap();
    assert_eq!(
        events::decode(&mouse, &moved),
        Some(Event::Moved { dx: 5, dy: -10 })
    );
    assert_eq!(events::presses(&[], &[0xC3]), vec![(0xC3, true)]);
    assert_eq!(events::presses(&[0xC3, 0x53], &[0x53]), vec![(0xC3, false)]);
    // A reply to Dashi's own request is no event.
    let reply = Report::parse(&hex("11ff091b00c3000000000000000000000000000000")).unwrap();
    assert!(!reply.is_event());
}

#[test]
fn saved_settings_come_back_without_anything_invalid() {
    let tree = crate::sysfs::testing::TempTree::empty();
    let store = store::Store::for_sysfs(&crate::sysfs::Sysfs::fake(&tree.path));
    let mut settings = MouseSettings {
        dpi: Some(1600),
        ..MouseSettings::default()
    };
    settings.buttons.insert("c3".into(), "launcher".into());
    settings.buttons.insert("53".into(), "format-disk".into());
    store
        .save(
            &[
                ("046d:b034".to_owned(), settings),
                ("../etc".to_owned(), MouseSettings::default()),
            ]
            .into(),
        )
        .unwrap();
    let loaded = store.load();
    assert_eq!(loaded.keys().collect::<Vec<_>>(), vec!["046d:b034"]);
    let mouse = &loaded["046d:b034"];
    assert_eq!(
        (mouse.dpi, mouse.action(0xC3), mouse.action(0x53)),
        (Some(1600), "launcher", "native")
    );
}

#[test]
fn settings_saved_by_dashi_hardware_are_carried_over_and_left_alone() {
    let tree = crate::sysfs::testing::TempTree::empty();
    let before = r#"{"mice":{"046d:b034":{"dpi":1600}}}"#;
    tree.file(".dashi-hardware/mice.json", before);
    let store = store::Store::for_sysfs(&crate::sysfs::Sysfs::fake(&tree.path));
    let mut mice = store.load();
    assert_eq!(mice["046d:b034"].dpi, Some(1600));
    mice.entry("046d:b034".into()).or_default().dpi = Some(800);
    store.save(&mice).unwrap();
    assert_eq!(store.load()["046d:b034"].dpi, Some(800));
    let old = std::fs::read_to_string(tree.path.join(".dashi-hardware/mice.json")).unwrap();
    assert_eq!(old.trim(), before);
}
