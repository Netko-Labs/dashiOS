//! `dashi-hardware displays` (every external monitor, as `Displays()`
//! says it) and `dashi-hardware displays set CONNECTOR KEY=VALUE…` (one
//! write and its read-back), for checking a real monitor as root.

use std::process::ExitCode;
use std::time::{Duration, Instant};

use super::monitors;
use crate::sysfs::Sysfs;

/// A slow monitor's probe: its capabilities and nine reads, retried.
const PATIENCE: Duration = Duration::from_secs(30);

fn settle(monitors: &super::Monitors) -> bool {
    let start = Instant::now();
    while !monitors.settled() {
        if start.elapsed() > PATIENCE {
            return false;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    true
}

pub(crate) fn run(sysfs: &Sysfs, rest: &[&str]) -> ExitCode {
    let monitors = monitors(sysfs);
    monitors.rescan();
    if !settle(&monitors) {
        eprintln!("dashi-hardware: a monitor is still being asked after {PATIENCE:?}");
    }
    match rest {
        [] => {}
        ["set", connector, pairs @ ..] if !pairs.is_empty() => {
            let mut values = Vec::new();
            for pair in pairs {
                match pair.split_once('=').map(|(k, v)| (k, v.parse::<i64>())) {
                    Some((key, Ok(value))) => values.push(((*key).to_owned(), value)),
                    _ => {
                        eprintln!("dashi-hardware: {pair}: want KEY=NUMBER");
                        return ExitCode::from(2);
                    }
                }
            }
            if let Err(error) = monitors.set(connector, &values) {
                eprintln!("dashi-hardware: {error}");
                return ExitCode::FAILURE;
            }
            settle(&monitors);
        }
        _ => {
            eprintln!("dashi-hardware: displays [set CONNECTOR KEY=NUMBER…]");
            return ExitCode::from(2);
        }
    }
    match serde_json::to_string_pretty(&monitors.json()) {
        Ok(text) => {
            println!("{text}");
            ExitCode::SUCCESS
        }
        Err(_) => ExitCode::FAILURE,
    }
}
