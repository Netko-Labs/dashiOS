//! Warm pinpoints in Starfisher's wake and between the rice paddies.

use std::f32::consts::{PI, TAU};

use super::{Canvas, Rgba, fade, glow, seed};

const GOLD: Rgba = Rgba(255, 195, 87, 255);
const CREAM: Rgba = Rgba(255, 243, 183, 255);

pub(super) fn firefly_station(c: &mut Canvas, t: f32) {
    // The lamp spills amber over the wood. Tiny reflections break along the far bank.
    let lamp = 0.80 + 0.12 * (2.1 * t).sin() + 0.08 * (3.8 * t).cos();
    glow(c, 1294., 562., 84., fade(GOLD, lamp * 0.32));
    glow(c, 1294., 562., 32., fade(CREAM, lamp * 0.58));
    for i in 0..22 {
        let x = 428. + 256. * seed(i) + 10. * (t + i as f32).sin();
        let y = 704. + seed(i + 77) * 13.;
        let glint = (t * 2.3 + i as f32 * 1.3).sin().max(0.);
        c.line(
            (x, y),
            (x + 18. * seed(i + 18), y),
            1.2,
            fade(GOLD, glint * 0.7),
        );
    }
    for i in 0..54 {
        // Each pulse is short and slightly out of step with its neighbours.
        let phase = seed(i) * TAU;
        let depth = seed(i + 85);
        let beat = t * (1.1 + seed(i + 212) * 1.6) + phase;
        let pulse = (0.5 + 0.5 * beat.sin()).powi(3);
        let drift = 0.52 * t + phase;
        let x = 344.
            + 1060. * seed(i + 152)
            + (18. + 46. * depth) * drift.sin()
            + 11. * (drift * 2.7).cos();
        let floor = 674. + seed(i + 333) * 152.;
        let y = if i < 29 {
            floor
        } else {
            212. + seed(i + 289) * 427.
        };
        let y = y + 27. * (drift * 1.3).cos() + 9. * (2.1 * drift).sin();
        let size = 1.1 + 2.1 * depth;
        glow(c, x, y, size * 10., fade(GOLD, pulse * 0.18));
        glow(c, x, y, size * 4., fade(GOLD, pulse * 0.58));
        glow(c, x, y, size * 1.8, fade(CREAM, pulse.sqrt()));
    }
}

pub(super) fn starfisher(c: &mut Canvas, t: f32) {
    glow(
        c,
        1117.,
        283.,
        106.,
        fade(GOLD, 0.10 + 0.045 * (t * 0.9).sin()),
    );
    for i in 0..162 {
        let x = 32. + 1600. * seed(i + 50);
        let y = 32. + 782. * seed(i + 288);
        // Leave the whale and cloud bank in front of the constellation.
        let at = 4 * (y as usize * c.width as usize + x as usize);
        if c.pixels[at] > 66 || c.pixels[at + 1] > 74 {
            continue;
        }
        let strength =
            (0.5 + 0.5 * (t * (0.76 + 1.34 * seed(i + 23)) + TAU * seed(i)).sin()).powi(2);
        let size = 1. + 2.8 * seed(i + 367).powi(3);
        glow(c, x, y, size * 2.3, fade(GOLD, strength * 0.36));
        glow(c, x, y, size, fade(CREAM, 0.2 + 0.8 * strength));
        if size > 3. {
            let ink = fade(CREAM, strength * 0.78);
            c.line((x - 3. * strength, y), (x + 3. * strength, y), 1., ink);
            c.line((x, y - 6. * strength), (x, y + 6. * strength), 1.2, ink);
        }
    }
    // A meteor crosses the open sky at the left, trailing a tapered brush stroke.
    let p = ((t + 2.) / 11.).fract() * 5.;
    if p < 1. {
        let head = (586. - 510. * p, 290. + 275. * p);
        let shine = (PI * p).sin();
        glow(c, head.0, head.1, 14., fade(GOLD, shine * 0.65));
        for i in 0..36 {
            let s = i as f32 / 36.;
            let x = head.0 + 160. * s;
            let y = head.1 - 86. * s;
            c.line(
                (x, y),
                (x + 4.5, y - 2.4),
                2.8 * (1. - s),
                fade(CREAM, shine * (1. - s).powi(2)),
            );
        }
    }
}
