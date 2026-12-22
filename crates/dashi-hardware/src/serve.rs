//! The system-bus service: `dev.dashi.Hardware1` on the system bus, D-Bus
//! activated, a polkit action per method (docs/hardware.md). It carries out
//! what it is asked, clamped; it decides no policy. `Changed` is emitted from
//! a thread that polls the sysfs files the knobs live in; `DisplaysChanged`
//! from the monitors' own threads (DDC/CI, docs/hardware.md "Monitors");
//! the mice's on their own interface (docs/hardware.md "Mice").

mod convert;
mod countdown;
mod curve;
mod interface;
mod mice;
mod polkit;
mod poll;

use std::process::ExitCode;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use zbus::blocking::connection;

use crate::cli::Args;
use crate::ddc::{self, Monitors};
use crate::machine::Machine;
use crate::mice::{self as logitech, Mice};

pub(crate) const BUS_NAME: &str = "dev.dashi.Hardware1";
pub(crate) const OBJECT_PATH: &str = "/dev/dashi/Hardware1";
pub(crate) const INTERFACE: &str = "dev.dashi.Hardware1";

/// A Curve Optimizer change awaiting confirmation until the countdown expires.
pub(crate) struct Pending {
    pub(crate) token: String,
    /// None after the deadline, while the helper is retrying a stock reset.
    pub(crate) confirm_before: Option<Instant>,
    pub(crate) all_core: Option<i32>,
    pub(crate) per_core: Vec<(u32, i32)>,
}

/// State the service shares between its methods, the poll thread and the
/// countdown threads.
pub(crate) struct Shared {
    pub(crate) machine: Mutex<Machine>,
    pub(crate) pending: Mutex<Option<Pending>>,
    /// External monitors over DDC/CI: their own lock and threads, never the machine's.
    pub(crate) monitors: Monitors,
    /// Logitech mice over HID++: their own lock and a thread per node.
    pub(crate) mice: Mice,
}

pub(crate) fn run(args: &Args) -> ExitCode {
    let sysfs = args.sysfs();
    let fake = sysfs.is_fake();
    let reader = (!fake).then(crate::smu::service_reader).flatten();
    let sysfs_for_monitors = sysfs.clone();
    let mut machine = Machine::open(sysfs, &args.models_dir());
    machine.pci_reader = reader;
    // The Slash bar forgot at boot: send what was set last (the shell's
    // ApplySavedTuning at login and after waking sends it again too).
    machine.restore_slash();
    let shared = Arc::new(Shared {
        machine: Mutex::new(machine),
        pending: Mutex::new(None),
        monitors: ddc::monitors(&sysfs_for_monitors),
        mice: logitech::mice(&sysfs_for_monitors),
    });

    let service = interface::Hardware1::new(Arc::clone(&shared));
    let mice_service = mice::Mice1::new(Arc::clone(&shared), fake);
    let builder = if fake {
        // A fake tree can't own a system-bus name; use the session bus so the
        // VM and a developer can drive it without root.
        connection::Builder::session()
    } else {
        connection::Builder::system()
    };
    let connection = match builder
        .and_then(|b| b.name(BUS_NAME))
        .and_then(|b| b.serve_at(OBJECT_PATH, service))
        .and_then(|b| b.serve_at(OBJECT_PATH, mice_service))
        .and_then(connection::Builder::build)
    {
        Ok(connection) => connection,
        Err(error) => {
            eprintln!("dashi-hardware: couldn't take {BUS_NAME}: {error}");
            return ExitCode::FAILURE;
        }
    };

    poll::spawn_poll(connection.clone(), Arc::clone(&shared));
    let signals = connection.clone();
    shared.monitors.on_change(move |json| {
        let _ = signals.emit_signal(
            None::<&str>,
            OBJECT_PATH,
            INTERFACE,
            "DisplaysChanged",
            &(json,),
        );
    });
    shared.monitors.watch();
    mice::wire(&connection, &shared);
    eprintln!("dashi-hardware: serving {BUS_NAME}");
    loop {
        std::thread::sleep(Duration::from_secs(3600));
    }
}
