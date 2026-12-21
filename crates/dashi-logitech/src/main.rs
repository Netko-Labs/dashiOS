//! dashi-logitech: Logitech mice over HID++ (docs/hardware.md, "Mice"), a
//! service and a package of its own. `serve` takes `dev.dashi.Mice1` on the
//! system bus; anything else is the CLI, for trying a mouse by hand.

mod ending;
mod mice;
mod serve;

use std::process::ExitCode;

use dashi_device_kit::sysfs::{self, Sysfs};

const USAGE: &str = "usage: dashi-logitech [--sysfs-root DIR] \
    [serve | set ID KEY=VALUE… | button ID CONTROL ACTION | host ID N]";

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let words: Vec<&str> = args.iter().map(String::as_str).collect();
    let (sysfs, words) = match words.as_slice() {
        ["--sysfs-root", root, rest @ ..] => (Sysfs::fake(root), rest),
        rest => (Sysfs::real(), rest),
    };
    match words {
        ["serve"] => serve::run(&sysfs),
        [] | ["set" | "button" | "host", ..] => mice::cli(&sysfs, words),
        _ => {
            eprintln!("{USAGE}");
            ExitCode::from(2)
        }
    }
}
