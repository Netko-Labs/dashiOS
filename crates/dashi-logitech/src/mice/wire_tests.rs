//! The allowlist holds: what Dashi must never send to a mouse cannot be
//! framed, and a whole probe and apply of the 3S touches nothing else.

use super::device::probe;
use super::fake::{FakeMouse, TABLE};
use super::features::{Call, Feature, pairing_sub};
use super::report::{DIRECT, Report};
use super::session::Session;
use super::settings::MouseSettings;
use super::{apply, caps};

/// Features of the 3S's table (and others') Dashi never touches: firmware
/// info and update (DFU), reset, GPIO, configuration, the BLE pre-pairing,
/// power modes, hidden and test features, authentication, onboard
/// profiles, report rate.
const NEVER: [u16; 16] = [
    0x0003, 0x00C2, 0x00C3, 0x00D0, 0x1802, 0x1803, 0x1805, 0x1806, 0x1816, 0x1830, 0x1E00, 0x1E02,
    0x1602, 0x8100, 0x8060, 0x1EB0,
];

#[test]
fn a_feature_off_the_allowlist_cannot_even_be_looked_up() {
    for id in NEVER {
        let [hi, lo] = id.to_be_bytes();
        assert!(Call::new(Feature::Root, 0, &[hi, lo]).is_err(), "{id:04x}");
        assert_eq!(Feature::from_id(id), None);
    }
    assert!(Call::new(Feature::Root, 0, &[0x1B, 0x04]).is_ok());
}

#[test]
fn functions_off_the_allowlist_are_refused() {
    let refused = [
        (Feature::Controls, 4),   // capabilities: unneeded
        (Feature::Controls, 5),   // reset every control's reporting
        (Feature::ChangeHost, 3), // set a host's cookie
        (Feature::HostsInfo, 4),  // name a host
        (Feature::HostsInfo, 5),  // move a host
        (Feature::Name, 3),
        (Feature::Dpi, 4),
        (Feature::Battery, 1),
        (Feature::WirelessStatus, 0),
        (Feature::Root, 2),
    ];
    for (feature, function) in refused {
        assert!(
            Call::new(feature, function, &[]).is_err(),
            "{feature:?} {function}"
        );
    }
}

#[test]
fn a_control_is_never_persistent_or_remapped() {
    let gesture = [0x00, 0xC3];
    for flags in [0x04, 0x08, 0x0C, 0x40, 0x80] {
        assert!(Call::new(Feature::Controls, 3, &[gesture[0], gesture[1], flags, 0, 0]).is_err());
    }
    // A remap to the middle button.
    assert!(Call::new(Feature::Controls, 3, &[0x00, 0xC3, 0x03, 0x00, 0x52]).is_err());
    assert!(Call::new(Feature::Controls, 3, &[0x00, 0xC3, 0x33, 0, 0]).is_ok());
}

#[test]
fn the_wheels_stay_the_mouses_own() {
    assert!(Call::new(Feature::HiResWheel, 2, &[0x03, 0, 0]).is_err());
    assert!(Call::new(Feature::HiResWheel, 2, &[0x06, 0, 0]).is_ok());
    assert!(Call::new(Feature::ThumbWheel, 2, &[0x01, 0, 0]).is_err());
    assert!(Call::new(Feature::ThumbWheel, 2, &[0x00, 1, 0]).is_ok());
}

#[test]
fn only_paired_slots_are_read_and_no_register_is_written() {
    assert_eq!(pairing_sub(true, 1), Some(0x51));
    assert_eq!(pairing_sub(false, 6), Some(0x26));
    assert_eq!(pairing_sub(true, 0), None);
    assert_eq!(pairing_sub(true, 7), None);
}

#[test]
fn probing_and_setting_the_3s_touches_only_the_allowlist() {
    for receiver in [false, true] {
        let fake = FakeMouse::new(receiver);
        let mut session = Session::new(Box::new(fake.clone()));
        let device = if receiver { 1 } else { DIRECT };
        if receiver {
            session.pairing(0x51).unwrap();
        }
        let mut mouse = probe(&mut session, device).unwrap().unwrap();
        let settings = MouseSettings {
            dpi: Some(1600),
            smart_shift: Some(30),
            free_spin: Some(false),
            hi_res_scroll: Some(true),
            invert_scroll: Some(true),
            invert_thumb_wheel: Some(true),
            buttons: [("53".to_owned(), "desktop-previous".to_owned())].into(),
        };
        let diverted = apply::apply(&mut session, &mut mouse, &settings, &Default::default());
        apply::release(&mut session, &mouse, &diverted);
        let state = fake.state();
        assert!(
            state.forbidden.is_empty(),
            "asked for {:?}",
            state.forbidden
        );
        for request in &state.requests {
            let report = Report::parse(request).unwrap();
            if report.device == DIRECT && receiver {
                // The receiver: a long register read of the pairing register, nothing else.
                assert_eq!((report.feature, report.address), (0x83, 0xB5));
                continue;
            }
            let id = TABLE[usize::from(report.feature)];
            assert!(Feature::from_id(id).is_some(), "feature {id:04x}");
        }
        assert!(
            !state
                .reporting
                .iter()
                .any(|(cid, _)| caps::PRIMARY_BUTTONS.contains(cid))
        );
    }
}
