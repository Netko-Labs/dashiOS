//! Yuzu. The compositor and the print press use the same drawing, clock and inks.
//! Layout is in 1600 × 900 design units with the subject to the right of the clock.

mod bath;
mod orchard;
mod paint;
mod paper;
mod pond;
mod sky;
mod station;
mod stream;
mod whale;

use paint::*;
use serde::{Deserialize, Serialize};

pub const WIDTH: u32 = 1920;
pub const HEIGHT: u32 = 1080;
pub const FPS: u32 = 24;
pub const PERIOD: u32 = 24;

#[derive(Debug, Copy, Clone, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Scene {
    Tidepool,
    CloudFerry,
    Orchard,
    Starfisher,
    MapleCurrent,
    FireflyStation,
    SaffronBath,
}

#[derive(Debug, Copy, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Look {
    Light,
    Dark,
}

#[derive(Debug, Copy, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Print {
    pub scene: Scene,
    pub look: Look,
}

/// A cached background, the tooth of the paper, and the moving drawing.
pub struct Illustration {
    scene: Scene,
    plate: Sheet,
    paper: paper::Paper,
}

impl Print {
    pub fn prepare(self) -> Illustration {
        let mut plate = Sheet::new(matches!(self.look, Look::Dark));
        match self.scene {
            Scene::Tidepool => pond::plate(&mut plate),
            Scene::CloudFerry => sky::plate(&mut plate),
            Scene::Orchard => orchard::plate(&mut plate),
            Scene::Starfisher => whale::plate(&mut plate),
            Scene::MapleCurrent => stream::plate(&mut plate),
            Scene::FireflyStation => station::plate(&mut plate),
            Scene::SaffronBath => bath::plate(&mut plate),
        }
        Illustration {
            scene: self.scene,
            plate,
            paper: paper::Paper::new(),
        }
    }
}

impl Illustration {
    /// Opaque sRGB pixels, ready for the compositor and lossless WebP export.
    pub fn frame(&self, frame: u32) -> Vec<u8> {
        let t = TAU * (frame % (FPS * PERIOD)) as f32 / (FPS * PERIOD) as f32;
        let mut sheet = self.plate.clone();
        match self.scene {
            Scene::Tidepool => pond::draw(&mut sheet, t),
            Scene::CloudFerry => sky::draw(&mut sheet, t),
            Scene::Orchard => orchard::draw(&mut sheet, t),
            Scene::Starfisher => whale::draw(&mut sheet, t),
            Scene::MapleCurrent => stream::draw(&mut sheet, t),
            Scene::FireflyStation => station::draw(&mut sheet, t),
            Scene::SaffronBath => bath::draw(&mut sheet, t),
        }
        let mut out = sheet.canvas.take();
        self.paper.print(&mut out);
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn changed(a: &[u8], b: &[u8]) -> usize {
        a.as_chunks::<4>()
            .0
            .iter()
            .zip(b.as_chunks::<4>().0.iter())
            .filter(|(lhs, rhs)| lhs.iter().zip(rhs.iter()).any(|(x, y)| x.abs_diff(*y) > 12))
            .count()
    }

    #[test]
    fn each_print_moves_and_returns_smoothly_to_its_opening_frame() {
        for scene in [
            Scene::Tidepool,
            Scene::CloudFerry,
            Scene::Orchard,
            Scene::Starfisher,
            Scene::MapleCurrent,
            Scene::FireflyStation,
            Scene::SaffronBath,
        ] {
            let drawing = Print {
                scene,
                look: Look::Light,
            }
            .prepare();
            let start = drawing.frame(0);
            assert_eq!(start.len(), (WIDTH * HEIGHT * 4) as usize);
            assert!(start.as_chunks::<4>().0.iter().all(|p| p[3] == 255));
            let moving = changed(&start, &drawing.frame(FPS * 3));
            let seam = changed(&start, &drawing.frame(FPS * PERIOD - 1));
            assert!(moving > 20000, "{scene:?} only moved {moving} pixels");
            assert!(
                seam < moving,
                "{scene:?} jumps on repeat ({seam} versus {moving})"
            );
        }
    }
}
