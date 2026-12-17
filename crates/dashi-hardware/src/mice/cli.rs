//! `dashi-hardware mice [set ID KEY=VALUE… | button ID CONTROL ACTION |
//! host ID N]`, as root, for trying a mouse by hand: it drives the mice
//! once (never while OpenLogi or the session's service has them), prints
//! `List()`'s JSON, and gives every button it diverted back as it leaves.

use std::process::ExitCode;
use std::time::{Duration, Instant};

use super::Mice;
use super::settings::Input;
use crate::sysfs::Sysfs;

fn parse_value(text: &str) -> Input {
    match text {
        "on" | "true" => Input::Bool(true),
        "off" | "false" => Input::Bool(false),
        _ => text.parse().map_or(Input::Int(-1), Input::Int),
    }
}

/// Wait until every node found has been asked (or a few seconds passed).
fn settle(mice: &Mice) {
    let deadline = Instant::now() + Duration::from_secs(5);
    while Instant::now() < deadline {
        {
            let state = mice.inner.state();
            if state.nodes.keys().all(|node| state.ready.contains(node)) {
                return;
            }
        }
        std::thread::sleep(Duration::from_millis(50));
    }
}

pub(crate) fn run(sysfs: &Sysfs, args: &[&str]) -> ExitCode {
    let mice = super::mice(sysfs);
    if let Err(error) = mice.drive("cli", "") {
        eprintln!("dashi-hardware: {error}");
        return ExitCode::FAILURE;
    }
    settle(&mice);
    let result = match args {
        [] => Ok(mice.json()),
        ["set", id, pairs @ ..] => {
            let values: Vec<(String, Input)> = pairs
                .iter()
                .filter_map(|pair| pair.split_once('='))
                .map(|(key, value)| (key.to_owned(), parse_value(value)))
                .collect();
            mice.set(id, &values)
        }
        ["button", id, control, action] => mice.set_button(id, control, action),
        ["host", id, host] => match host.parse() {
            Ok(host) => mice.switch_host(id, host),
            Err(_) => Err(crate::machine::OpError::Invalid(format!(
                "“{host}” is not a host"
            ))),
        },
        _ => Err(crate::machine::OpError::Invalid(
            "mice [set ID KEY=VALUE… | button ID CONTROL ACTION | host ID N]".into(),
        )),
    };
    // Let the node threads send it, then give the buttons back.
    std::thread::sleep(Duration::from_millis(300));
    let _ = mice.drive("cli", "openlogi");
    std::thread::sleep(Duration::from_millis(300));
    match result {
        Ok(json) => {
            println!(
                "{}",
                serde_json::to_string_pretty(&json).unwrap_or_default()
            );
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("dashi-hardware: {error}");
            ExitCode::FAILURE
        }
    }
}
