use super::*;

const REMOTE: &str = "/org/bluez/hci0/dev_1";

fn value(value: impl Into<Value<'static>>) -> OwnedValue {
    OwnedValue::try_from(value.into()).expect("no file descriptors in a test's value")
}

fn path(path: &str) -> OwnedObjectPath {
    OwnedObjectPath::try_from(path).expect("a valid path")
}

fn device(modalias: &'static str, not: &str) -> HashMap<String, Properties> {
    let mut properties = Properties::from([("Modalias".to_owned(), value(modalias))]);
    for name in ["Paired", "Trusted", "Connected", "ServicesResolved"] {
        properties.insert(name.to_owned(), value(name != not));
    }
    HashMap::from([(DEVICE.to_owned(), properties)])
}

fn gatt(interface: &str, uuid: &'static str) -> HashMap<String, Properties> {
    HashMap::from([(
        interface.to_owned(),
        Properties::from([("UUID".to_owned(), value(uuid))]),
    )])
}

#[test]
fn only_a_paired_trusted_and_connected_remote_is_read() {
    let usb_c = "bluetooth:v004Cp0315d0001";
    let found = |modalias, not| remotes(&Objects::from([(path(REMOTE), device(modalias, not))]));
    assert_eq!(found(usb_c, ""), [REMOTE]);
    for missing in ["Paired", "Trusted", "Connected", "ServicesResolved"] {
        assert!(found(usb_c, missing).is_empty(), "read without {missing}");
    }
    // The black remote's buttons are laid out otherwise; a headset has none.
    assert!(found("bluetooth:v004Cp026Dd0001", "").is_empty());
    assert!(found("bluetooth:v004Cp2002d0001", "").is_empty());
}

#[test]
fn reports_are_the_devices_own_with_their_references() {
    let objects = Objects::from([
        (
            path("/org/bluez/hci0/dev_1/service1/char1"),
            gatt(CHARACTERISTIC, REPORT),
        ),
        (
            path("/org/bluez/hci0/dev_1/service1/char1/desc1"),
            gatt(DESCRIPTOR, REPORT_REFERENCE),
        ),
        (
            path("/org/bluez/hci0/dev_1/service1/char1/desc2"),
            gatt(DESCRIPTOR, "00002902-0000-1000-8000-00805f9b34fb"),
        ),
        // Another device, whose path starts the same.
        (
            path("/org/bluez/hci0/dev_12/service1/char1"),
            gatt(CHARACTERISTIC, REPORT),
        ),
        (
            path("/org/bluez/hci0/dev_12/service1/char1/desc1"),
            gatt(DESCRIPTOR, REPORT_REFERENCE),
        ),
    ]);
    let report = "/org/bluez/hci0/dev_1/service1/char1".to_owned();
    assert_eq!(
        reports(&objects, REMOTE),
        [(report.clone(), format!("{report}/desc1"))]
    );
}

#[test]
fn signals_say_what_matters_and_nothing_else() {
    let signal = |interface, name: &str, value: Value<'static>| {
        changed_signal(
            REMOTE.to_owned(),
            interface,
            &HashMap::from([(name.to_owned(), value)]),
        )
    };
    let path = REMOTE.to_owned();
    assert_eq!(
        signal(CHARACTERISTIC, "Value", vec![8u8, 0].into()),
        Some(Signal::Value {
            path: path.clone(),
            value: vec![8, 0]
        })
    );
    assert_eq!(signal(CHARACTERISTIC, "Value", "no bytes".into()), None);
    assert_eq!(signal(CHARACTERISTIC, "Notifying", true.into()), None);
    assert_eq!(
        signal(DEVICE, "Connected", false.into()),
        Some(Signal::Gone { path })
    );
    assert_eq!(signal(DEVICE, "Connected", true.into()), None);
    assert_eq!(
        signal(DEVICE, "ServicesResolved", true.into()),
        Some(Signal::Look)
    );
    assert_eq!(signal(DEVICE, "RSSI", (-40i16).into()), None);
}

#[test]
fn only_bluez_itself_presses_keys() {
    let heard = |sender: &str, signal| Heard {
        sender: sender.to_owned(),
        signal,
    };
    let press = || Signal::Value {
        path: REMOTE.to_owned(),
        value: vec![8, 0],
    };
    assert!(heard(":1.5", press()).is_true(Some(":1.5")));
    assert!(!heard(":1.99", press()).is_true(Some(":1.5")));
    assert!(!heard(":1.99", press()).is_true(None));
    // Nor may another program say that BlueZ moved.
    assert!(!heard(":1.99", Signal::Restarted).is_true(Some(":1.5")));
    assert!(heard(BUS, Signal::Restarted).is_true(None));
}
