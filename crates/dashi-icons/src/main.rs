//! `dashi-icons-raster`: Dashi's icons drawn to PNG for the installed icon theme (design.html IC-4; `spin/build-rpms`
//! runs it through `packages/shell/bin/dashi-icons.ts bake`). It reads one job a line on standard input, `IN<TAB>OUT<TAB>PX`:
//! the SVG `IN` drawn `PX` pixels wide (its height by its aspect) into the PNG `OUT`. resvg draws it, as the Metal host
//! draws the same SVG in the shell (Chrome, which drew the Mochi set, gives the same pixels; librsvg drops masked
//! glyphs). A job that fails is reported with its line and the run exits 1 once every job has been tried.

use std::io::{self, BufRead};
use std::process::ExitCode;

mod raster;

fn main() -> ExitCode {
    let stdin = io::stdin();
    let mut failed = 0usize;
    let mut drawn = 0usize;
    for (number, line) in stdin.lock().lines().enumerate() {
        let line = match line {
            Ok(line) => line,
            Err(error) => {
                eprintln!("dashi-icons-raster: reading line {}: {error}", number + 1);
                return ExitCode::FAILURE;
            }
        };
        if line.trim().is_empty() {
            continue;
        }
        match raster::Job::parse(&line).and_then(|job| job.run()) {
            Ok(()) => drawn += 1,
            Err(error) => {
                failed += 1;
                eprintln!("dashi-icons-raster: line {}: {error}", number + 1);
            }
        }
    }
    eprintln!("dashi-icons-raster: {drawn} drawn, {failed} failed");
    if failed > 0 {
        ExitCode::FAILURE
    } else {
        ExitCode::SUCCESS
    }
}
