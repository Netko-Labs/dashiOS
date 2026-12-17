//! Motion for the seven Yuzu prints. The original stays in source coordinates.
//! Each frame goes through the same crop, scaling and glass as a still picture.

mod air;
mod light;
mod water;

use std::{
    sync::mpsc::{Receiver, RecvTimeoutError},
    time::{Duration, Instant},
};

use smithay::reexports::calloop::channel::SyncSender;

use super::layer::Frame;
use crate::render::canvas::{Canvas, Rgba};

#[derive(Debug, Clone, Copy, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "kebab-case")]
pub(crate) enum Scene {
    Tidepool,
    CloudFerry,
    Orchard,
    Starfisher,
    MapleCurrent,
    FireflyStation,
    SaffronBath,
}

const SIZE: (i32, i32) = (1672, 941);
const INTERVAL: Duration = Duration::from_nanos(1_000_000_000 / 24);

/// Run on the picture decoder's thread. The first frame is always the print,
/// even when already paused. Replacing the wallpaper drops the command sender,
/// waking a sleeping worker immediately. Only playing time advances the scene.
pub(super) fn play(
    scene: Scene,
    print: Frame,
    frames: SyncSender<Result<Frame, String>>,
    commands: Receiver<bool>,
    mut paused: bool,
) {
    if (print.width, print.height) != SIZE {
        let _ = frames.send(Err("motion requires a 1672 × 941 print".into()));
        return;
    }
    let base = print.rgba.clone();
    if frames.send(Ok(print)).is_err() {
        return;
    }
    let mut elapsed = Duration::ZERO;
    let mut tick = Instant::now();
    loop {
        if paused {
            let Ok(stop) = commands.recv() else { break };
            paused = stop;
            tick = Instant::now();
            continue;
        }
        match commands.recv_timeout(INTERVAL.saturating_sub(tick.elapsed())) {
            Ok(stop) => paused = stop,
            Err(RecvTimeoutError::Disconnected) => break,
            Err(RecvTimeoutError::Timeout) => {
                elapsed += tick.elapsed();
                tick = Instant::now();
                let frame = scene.draw(&base, elapsed.as_secs_f32());
                // A busy compositor only needs one pending frame.
                let _ = frames.try_send(Ok(frame));
            }
        }
    }
}

impl Scene {
    fn draw(self, base: &[u8], time: f32) -> Frame {
        let (width, height) = SIZE;
        let mut canvas = Canvas {
            width,
            height,
            pixels: base.to_vec(),
        };
        match self {
            Self::Tidepool => water::tidepool(&mut canvas, time),
            Self::CloudFerry => air::cloud_ferry(&mut canvas, time),
            Self::Orchard => air::orchard(&mut canvas, time),
            Self::Starfisher => light::starfisher(&mut canvas, time),
            Self::MapleCurrent => water::maple_current(&mut canvas, time),
            Self::FireflyStation => light::firefly_station(&mut canvas, time),
            Self::SaffronBath => water::saffron_bath(&mut canvas, time),
        }
        Frame {
            width,
            height,
            rgba: canvas.pixels,
        }
    }
}

/// Stable spacing and independent speeds without keeping a particle simulation.
fn seed(i: u32) -> f32 {
    let n = i.wrapping_add(1).wrapping_mul(0x9e37_79b9);
    let mixed = (n ^ (n >> 16)).wrapping_mul(0x85eb_ca6b);
    (mixed >> 8) as f32 / 16_777_216.0
}

fn fade(color: Rgba, alpha: f32) -> Rgba {
    Rgba(
        color.0,
        color.1,
        color.2,
        (f32::from(color.3) * alpha.clamp(0., 1.)) as u8,
    )
}

/// A soft pool of light with a smooth edge.
fn glow(c: &mut Canvas, x: f32, y: f32, r: f32, color: Rgba) {
    if color.3 == 0 {
        return;
    }
    for row in (y - r).floor() as i32..=(y + r) as i32 {
        for col in (x - r).floor() as i32..=(x + r) as i32 {
            let d = ((col as f32 + 0.5 - x).powi(2) + (row as f32 + 0.5 - y).powi(2)) / (r * r);
            if d < 1. {
                c.blend(col, row, color, (1. - d).powi(3));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_scene_moves_on_the_original_canvas_and_repeats_at_the_same_time() {
        let base = [10, 20, 38, 255].repeat((SIZE.0 * SIZE.1) as usize);
        for scene in [
            Scene::Tidepool,
            Scene::CloudFerry,
            Scene::Orchard,
            Scene::Starfisher,
            Scene::MapleCurrent,
            Scene::FireflyStation,
            Scene::SaffronBath,
        ] {
            let first = scene.draw(&base, 0.9);
            assert_eq!((first.width, first.height), SIZE);
            assert!(first.rgba != base, "{scene:?} is blank");
            assert!(
                first.rgba != scene.draw(&base, 1.5).rgba,
                "{scene:?} is still"
            );
            assert!(
                first.rgba == scene.draw(&base, 0.9).rgba,
                "{scene:?} drifted"
            );
        }
    }
}
