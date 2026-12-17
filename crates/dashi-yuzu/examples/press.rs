//! Render a single print or a complete period as raw RGBA on stdout.
//! cargo run --release -p dashi-yuzu --example press -- tidepool light [loop|frame]
use dashi_yuzu::{FPS, PERIOD, Print};
use std::io::{self, Write};
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = std::env::args().skip(1);
    let scene = args.next().ok_or("missing scene")?;
    let look = args.next().ok_or("missing look")?;
    let print: Print = serde_json::from_value(serde_json::json!({"scene":scene,"look":look}))?;
    let drawing = print.prepare();
    let mut out = io::stdout().lock();
    let range = match args.next().as_deref() {
        Some("loop") => 0..FPS * PERIOD,
        Some(frame) => {
            let f = frame.parse::<u32>()?;
            f..f + 1
        }
        None => 0..1,
    };
    for frame in range {
        out.write_all(&drawing.frame(frame))?;
    }
    Ok(())
}
