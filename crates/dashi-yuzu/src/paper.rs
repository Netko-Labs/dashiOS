//! A fixed screen of fine fibres and slower variations in the paper stock.
//! The ink moves across the paper. The grain itself never flickers.
use crate::{HEIGHT, WIDTH, paint::hash};
pub struct Paper(Vec<i8>);
impl Paper {
    pub fn new() -> Self {
        let mut grain = Vec::with_capacity((WIDTH * HEIGHT) as usize);
        for y in 0..HEIGHT {
            for x in 0..WIDTH {
                let h = hash(y * WIDTH + x);
                let fleck = ((h & 31) + (h >> 6 & 31)) as i32 - 31;
                let fibre = ((hash((y / 2) * WIDTH + x / 6) & 15) as i32 - 8)
                    + ((hash((y / 7) * WIDTH + x / 5) & 7) as i32 - 4);
                grain.push(((fleck + fibre) * 3 / 5) as i8);
            }
        }
        Self(grain)
    }
    pub fn print(&self, pixels: &mut [u8]) {
        for (px, &d) in pixels.as_chunks_mut::<4>().0.iter_mut().zip(&self.0) {
            let shade = (i16::from(d) * (64 + i16::from(px[1]).min(160))) >> 8;
            for v in &mut px[..3] {
                *v = (i16::from(*v) + shade).clamp(0, 255) as u8
            }
        }
    }
}
