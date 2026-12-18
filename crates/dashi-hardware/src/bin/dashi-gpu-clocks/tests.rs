use super::trial::{Clock, Offset, attempt, inspect};
use super::*;
use std::cell::{Cell, RefCell};
use std::os::unix::net::UnixStream;

const ID: &str = "GPU-12345678-1234-1234-abcd-000000000000";

#[derive(Default)]
struct Driver {
    current: Cell<i32>,
    calls: RefCell<Vec<(Domain, i32)>>,
    fail: Cell<bool>,
    silent: Cell<bool>,
    unsupported: Cell<bool>,
}

impl Clock for Driver {
    fn id(&self) -> Result<String, String> {
        Ok(ID.into())
    }
    fn get(&self, domain: Domain) -> Result<Offset, String> {
        if self.unsupported.get() || domain == Domain::Memory {
            return Err("not supported".into());
        }
        Ok(Offset {
            min: -100,
            max: 100,
            current: self.current.get(),
        })
    }
    fn set(&self, domain: Domain, value: i32) -> Result<(), String> {
        self.calls.borrow_mut().push((domain, value));
        if !self.silent.get() {
            self.current.set(value);
        }
        if self.fail.replace(false) {
            return Err("driver failure after applying".into());
        }
        Ok(())
    }
}

fn change() -> Change {
    Change {
        id: ID.into(),
        domain: Domain::Graphics,
        before: 0,
        after: -10,
    }
}

#[test]
fn accepts_only_explicit_commands_and_card_names() {
    let args = |s: &str| s.split_whitespace().map(String::from).collect::<Vec<_>>();
    let good = args(&format!("try card0 {ID} graphics 0 -10"));
    assert_eq!(parse(&good).unwrap(), ("card0", Some(change())));
    for command in [
        "inspect card0/memory",
        "inspect ..",
        "inspect card+1",
        "inspect card",
        "try card0 unknown graphics 0 10",
        "inspect card0 extra",
        "try card0 0 0",
    ] {
        assert!(parse(&args(command)).is_err());
    }
    for pair in [
        "voltage 0 2",
        "memory 0 -20000",
        "graphics 1.0 70",
        "graphics 1 2 3",
    ] {
        assert!(parse(&args(&format!("try card0 {ID} {pair}"))).is_err());
    }
}

#[test]
fn inspection_never_sets_clocks_and_omits_unavailable_domains() {
    let gpu = Driver::default();
    let report = inspect(&gpu).unwrap();
    assert_eq!(report.id, ID);
    assert_eq!(report.graphics.unwrap().current, 0);
    assert!(report.memory.is_none());
    gpu.current.set(200);
    assert!(inspect(&gpu).is_err());
    assert!(gpu.calls.borrow().is_empty());
}

#[test]
fn invalid_requests_cannot_write_any_clock() {
    let gpu = Driver::default();
    for bad in [
        Change {
            id: "different".into(),
            ..change()
        },
        Change {
            before: 5,
            ..change()
        },
        Change {
            after: 101,
            ..change()
        },
        Change {
            after: -101,
            ..change()
        },
        Change {
            after: 0,
            ..change()
        },
        Change {
            domain: Domain::Memory,
            ..change()
        },
    ] {
        assert!(attempt(&gpu, &bad, || panic!()).is_err());
    }
    assert!(gpu.calls.borrow().is_empty());
}

#[test]
fn explicit_keep_changes_one_clock_and_cancellation_restores_the_nonzero_baseline() {
    let gpu = Driver::default();
    assert!(attempt(&gpu, &change(), || true).unwrap());
    assert_eq!(gpu.current.get(), -10);
    let restore = Change {
        before: -10,
        after: 0,
        ..change()
    };
    assert!(!attempt(&gpu, &restore, || false).unwrap());
    assert_eq!(gpu.current.get(), -10);
    assert_eq!(
        *gpu.calls.borrow(),
        [
            (Domain::Graphics, -10),
            (Domain::Graphics, 0),
            (Domain::Graphics, -10)
        ]
    );
    assert!(attempt(&gpu, &restore, || true).unwrap());
    assert_eq!(gpu.current.get(), 0);
}

#[test]
fn rejected_or_unverified_changes_cannot_be_kept() {
    let gpu = Driver::default();
    gpu.fail.set(true);
    assert!(attempt(&gpu, &change(), || panic!()).is_err());
    assert_eq!(gpu.current.get(), 0);
    assert_eq!(gpu.calls.borrow().len(), 2);
    gpu.silent.set(true);
    assert!(attempt(&gpu, &change(), || panic!()).is_err());
    assert_eq!(gpu.current.get(), 0);
    assert_eq!(gpu.calls.borrow().len(), 3);
}

#[test]
fn independent_changes_are_not_clobbered_and_failed_restores_are_reported() {
    let gpu = Driver::default();
    let other = attempt(&gpu, &change(), || {
        gpu.current.set(-20);
        false
    });
    assert!(other.unwrap_err().contains("Another tool"));
    assert_eq!(gpu.current.get(), -20);
    gpu.current.set(0);
    let result = attempt(&gpu, &change(), || {
        gpu.silent.set(true);
        false
    });
    assert!(result.unwrap_err().contains("Could not restore"));
}

#[test]
fn silence_eof_or_a_cancel_byte_always_undoes_the_trial() {
    let (input, mut other) = UnixStream::pair().unwrap();
    let gpu = Driver::default();
    assert!(has_client(input.as_raw_fd()));
    let run = || attempt(&gpu, &change(), || keep(input.as_raw_fd(), 0)).unwrap();
    assert!(!run());
    other.write_all(b"r").unwrap();
    assert!(!has_client(input.as_raw_fd()));
    assert!(!run());
    drop(other);
    assert!(!has_client(input.as_raw_fd()));
    assert!(!run());
    assert_eq!(gpu.current.get(), 0);
    let (input, mut other) = UnixStream::pair().unwrap();
    other.write_all(b"k").unwrap();
    assert!(keep(input.as_raw_fd(), 0));
}

#[test]
fn an_asleep_card_or_different_driver_is_rejected_before_loading_nvml() {
    let root = std::env::temp_dir().join(format!("dashi-offsets-{}", std::process::id()));
    fs::create_dir(&root).unwrap();
    let card = root.join("card0");
    let device = root.join("0000:64:00.0");
    fs::create_dir(&card).unwrap();
    fs::create_dir_all(device.join("power")).unwrap();
    std::os::unix::fs::symlink(&device, card.join("device")).unwrap();
    std::os::unix::fs::symlink("/sys/bus/pci/drivers/nvidia", device.join("driver")).unwrap();
    fs::write(device.join("vendor"), "0x10de\n").unwrap();
    fs::write(device.join("power/runtime_status"), "suspended\n").unwrap();
    assert!(awake_device(&root, "card0").unwrap_err().contains("asleep"));
    fs::write(device.join("power/runtime_status"), "active\n").unwrap();
    assert_eq!(awake_device(&root, "card0").unwrap(), "0000:64:00.0");
    fs::write(device.join("vendor"), "0x1002").unwrap();
    assert!(awake_device(&root, "card0").is_err());
    fs::remove_dir_all(&root).unwrap();
}
