//! dashi-play: Dashi's film player (docs/play.md). The app that shows a film runs it, speaks to it over its standard
//! input and output (protocol.rs), and shows its frames in a Metal `Embed` whose socket it listens on (link.rs).
//!
//!   dashi-play serve --embed SOCKET          play what the app asks, until it says stop or goes
//!   dashi-play still FILM [--out JPEG] [--width N]   one frame, and what the film is, as one line of JSON
//!   dashi-play measure FILM [--width W] [--height H] [--seconds S]   how fast it decodes and fits, nothing shown

mod fit;
#[cfg(test)]
mod fixtures;
mod link;
mod measure;
mod player;
mod protocol;
mod said;
mod serve;
mod sink;
mod slot;
mod still;
mod wire;

use std::{path::Path, process::ExitCode};

/// A tile's frame is no wider than this unless asked: a tile on a 4K screen.
const STILL_WIDTH: u32 = 656;

const USAGE: &str = "usage: dashi-play serve --embed SOCKET | still FILM [--out JPEG] [--width N] | measure FILM [--width W] [--height H] [--seconds S]";

/// The value after `--name`, if it is there.
fn option<'a>(args: &'a [String], name: &str) -> Option<&'a str> {
    args.iter()
        .position(|arg| arg == name)
        .and_then(|at| args.get(at + 1))
        .map(String::as_str)
}

fn number(args: &[String], name: &str, otherwise: u32) -> u32 {
    option(args, name)
        .and_then(|value| value.parse().ok())
        .filter(|value| *value > 0)
        .unwrap_or(otherwise)
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let film = args
        .get(1)
        .filter(|arg| !arg.starts_with("--"))
        .map(Path::new);
    if let Err(error) = gstreamer::init() {
        eprintln!("dashi-play: GStreamer: {error}");
        return ExitCode::FAILURE;
    }
    match (args.first().map(String::as_str), film) {
        (Some("serve"), _) => match option(&args, "--embed") {
            Some(socket) => serve::serve(Path::new(socket)),
            None => usage(),
        },
        (Some("still"), Some(film)) => {
            let found = still::still(
                film,
                option(&args, "--out").map(Path::new),
                number(&args, "--width", STILL_WIDTH),
            );
            println!("{}", serde_json::to_string(&found).unwrap_or_default());
            ExitCode::SUCCESS
        }
        (Some("measure"), Some(film)) => {
            let size = (
                number(&args, "--width", 1920),
                number(&args, "--height", 1080),
            );
            match measure::measure(film, size, u64::from(number(&args, "--seconds", 20))) {
                Ok(line) => {
                    println!("{line}");
                    ExitCode::SUCCESS
                }
                Err(error) => {
                    eprintln!("dashi-play: {error}");
                    ExitCode::FAILURE
                }
            }
        }
        _ => usage(),
    }
}

fn usage() -> ExitCode {
    eprintln!("{USAGE}");
    ExitCode::from(2)
}
