//! What a unified window's shapes sleep in: picked against what is drawn under
//! them, not by the Dark Mode setting alone. An app keeps its own appearance
//! (Toasti in Dark on a Light desktop) and its sidebar's glass shows what is
//! behind the window, so the sub's ink of the desktop's mode can vanish there
//! (`#62657C` on Toasti's Dark glass `#6D6C6C`: 1.10:1). The compositor reads
//! the strip under the lights (`wm/lights_ink.rs`) and keeps the first ink
//! that reaches `FLOOR` against all of it (D1546).

use super::colors::{DEEP, PALE};
use crate::render::canvas::Rgba;

/// The least contrast the shapes keep at rest against what is under them
/// (WCAG's 3:1 for controls).
pub(crate) const FLOOR: f64 = 3.0;

/// A window not in front: the pale or deep shapes at this opacity (faint, as D840 asks).
const FAINT_ALPHA: u8 = 0x8c;

/// The shapes at rest, in front and behind.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Ink {
    pub rest: Rgba,
    pub faint: Rgba,
}

/// What is under the shapes: the luminance its darker and its lighter tenth reach.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct Backdrop {
    pub dark_end: f64,
    pub light_end: f64,
}

/// An sRGB colour's relative luminance (WCAG).
pub(crate) fn luminance(r: u8, g: u8, b: u8) -> f64 {
    let linear = |c: u8| {
        let c = f64::from(c) / 255.0;
        if c <= 0.04045 {
            c / 12.92
        } else {
            ((c + 0.055) / 1.055).powf(2.4)
        }
    };
    0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

/// The contrast ratio of two luminances.
pub(crate) fn contrast(a: f64, b: f64) -> f64 {
    (a.max(b) + 0.05) / (a.min(b) + 0.05)
}

/// The least contrast `ink` keeps against any of `backdrop`.
fn worst(ink: Rgba, backdrop: Backdrop) -> f64 {
    let l = luminance(ink.0, ink.1, ink.2);
    contrast(l, backdrop.dark_end).min(contrast(l, backdrop.light_end))
}

/// The shapes' ink over `backdrop` in a mode (`dark`): the mode's own sub
/// where it reaches the floor (most windows: nothing changes), else the other
/// mode's, else pale or deep; when none reaches it (a backdrop half black,
/// half white), the one that comes nearest.
pub(crate) fn pick(dark: bool, backdrop: Backdrop) -> Ink {
    let (own, other) = (mode_ink(dark), mode_ink(!dark));
    let candidates = [own, other, faded(PALE), faded(DEEP)];
    candidates
        .iter()
        .find(|ink| worst(ink.rest, backdrop) >= FLOOR)
        .copied()
        .unwrap_or_else(|| {
            let best = |ink: &&Ink| worst(ink.rest, backdrop);
            let max = candidates.iter().max_by(|a, b| best(a).total_cmp(&best(b)));
            *max.unwrap_or(&own)
        })
}

/// A mode's own shapes: the sub's ink, faint behind (colors.rs).
fn mode_ink(dark: bool) -> Ink {
    let colors = super::colors::palette(dark, true);
    Ink {
        rest: colors.rest,
        faint: colors.idle_light,
    }
}

fn faded(rest: Rgba) -> Ink {
    Ink {
        rest,
        faint: Rgba(rest.0, rest.1, rest.2, FAINT_ALPHA),
    }
}

/// What is under the shapes in `rgba` (R, G, B, A rows, `width` × `height`
/// device pixels of the lights' area at `scale`): every pixel but those the
/// shapes cover, grown under the pointer. None when nothing is left to read.
pub(crate) fn backdrop(rgba: &[u8], width: i32, height: i32, scale: f64) -> Option<Backdrop> {
    let (first, last) = (11.0 * scale, 69.0 * scale);
    let (middle, reach) = (f64::from(height) / 2.0, 9.0 * scale);
    let mut lums = Vec::new();
    for y in 0..height {
        let (cy, row) = (f64::from(y) + 0.5, (y * width * 4) as usize);
        for x in 0..width {
            let cx = f64::from(x) + 0.5;
            if (cy - middle).abs() < reach && cx > first && cx < last {
                continue;
            }
            let i = row + (x * 4) as usize;
            let px = rgba.get(i..i + 3)?;
            lums.push(luminance(px[0], px[1], px[2]));
        }
    }
    if lums.is_empty() {
        return None;
    }
    lums.sort_by(f64::total_cmp);
    let at = |share: f64| lums[((lums.len() - 1) as f64 * share).round() as usize];
    Some(Backdrop {
        dark_end: at(0.1),
        light_end: at(0.9),
    })
}

#[cfg(test)]
#[path = "ink_tests.rs"]
mod tests;
