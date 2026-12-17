//! Water in three perspectives. Broken rings pick up the ink from the
//! original waves, then taper away as the wave front spreads out.

use std::f32::consts::{PI, TAU};

use super::{Canvas, Rgba, fade, glow, seed};

const PEARL: Rgba = Rgba(255, 231, 179, 255);

fn ripple(c: &mut Canvas, center: (f32, f32), radius: f32, aspect: f32, age: f32, alpha: f32) {
    let wave = radius * (0.02 + age * (1.24 - 0.26 * age));
    let shine = (PI * age).sin().sqrt() * (1. - age) * alpha;
    let steps = (wave * 1.6).ceil().max(32.) as usize;
    let mut last = (center.0 + wave, center.1);
    for i in 1..=steps {
        let a = TAU * i as f32 / steps as f32;
        let r = wave + 0.65 * (6. * a + 4. * age).sin() + 0.45 * (13. * a - 3. * age).sin();
        let point = (center.0 + r * a.cos(), center.1 + aspect * r * a.sin());
        let sheen = 0.48 + 0.33 * (3. * a + 4. * age).sin() + 0.19 * (9. * a - age * 8.).cos();
        c.line(last, point, 0.65 + 0.86 * sheen, fade(PEARL, shine * sheen));
        last = point;
    }
}

pub(super) fn tidepool(c: &mut Canvas, t: f32) {
    // The tiny white seed at the centre of the two koi is the point of impact.
    for i in 0..3 {
        let age = (t / 8. + i as f32 / 3.).fract();
        ripple(c, (1247., 454.), 406., 0.87, age, 0.68);
        ripple(c, (1247., 454.), 393., 0.87, age, 0.24);
    }
    let pulse = (1. - (t * 3. / 8.).fract()).powi(5);
    glow(c, 1247., 454., 23., fade(PEARL, pulse * 0.68));
    for i in 0..4 {
        let x = 134. + seed(i + 34) * 548.;
        let y = 126. + seed(i + 58) * 680.;
        let p = ((t / 13. + i as f32 / 4.).fract() * 2.8).min(1.);
        if p < 1. {
            ripple(c, (x, y), 128., 0.89, p, 0.46);
            ripple(c, (x, y), 95., 0.89, p, 0.26);
        }
    }
    // Fine flecks of reflected gold turning with the eddy.
    for i in 0..56 {
        let a = TAU * seed(i) - (0.026 + 0.03 * seed(i + 23)) * t;
        let r = 65. + 516. * seed(i + 76);
        let x = 1247. + a.cos() * r;
        let y = 454. + a.sin() * r * 0.87;
        let flash = (t * 1.2 + i as f32).sin().max(0.).powi(2);
        glow(c, x, y, 3. + 3. * seed(i + 132), fade(PEARL, flash * 0.8));
    }
}

pub(super) fn saffron_bath(c: &mut Canvas, t: f32) {
    let frost = Rgba(255, 250, 233, 255);
    // Warm vapour lifts from the water and spreads as it cools.
    for i in 0..14 {
        let p = (t * 0.12 + i as f32 / 14.).fract();
        let x = 755. + 72. * (6. * p + t * 0.7).sin() + 29. * (p * 12. + t * 0.44).cos();
        glow(
            c,
            x,
            551. - 588. * p,
            55. + 46. * p,
            fade(frost, 0.13 * (p * PI).sin()),
        );
    }
    for i in 0..83 {
        let z = seed(i + 93);
        let p = (seed(i + 31) + t * (0.044 + 0.07 * z)).fract();
        let x = 1672. * seed(i) + 40. * (t * 0.86 + i as f32).sin() - 120. * p + 60.;
        let y = -12. + 970. * p;
        glow(c, x, y, 2.5 + 6. * z * z, fade(frost, 0.54 + z * 0.44));
    }
    for i in 0..8 {
        let p = (t / 4.5 + seed(i)).fract();
        let center = (116. + seed(i + 21) * 835., 395. + seed(i + 83) * 502.);
        ripple(c, center, 62. + seed(i + 56) * 53., 0.14, p, 0.84);
    }
}

// A red maple leaf, with seven lobes folding along the stem. The warm
// half catches light as the leaf turns, even in the shaded part of the stream.
fn maple(c: &mut Canvas, x: f32, y: f32, angle: f32, size: f32, alpha: f32) {
    let red = fade(Rgba(176, 34, 22, 255), alpha);
    let vermilion = fade(Rgba(217, 57, 18, 230), alpha);
    c.line(
        (x, y),
        (x - size * angle.cos() * 0.78, y - size * angle.sin() * 0.54),
        1.5,
        red,
    );
    for lobe in -3i32..=3 {
        let a = angle + 0.79 * lobe as f32;
        let len = size * (1. - 0.106 * lobe.abs() as f32);
        let (s, co) = a.sin_cos();
        for j in 0..18 {
            let u = j as f32 / 17.;
            let w = 0.165 * len * (PI * u).sin();
            let mid = (x + u * len * co, y + 0.74 * u * len * s);
            c.line((mid.0 - w * s, mid.1 + w * co), mid, 1.65, red);
            c.line(mid, (mid.0 + w * s, mid.1 - w * co), 1.65, vermilion);
        }
    }
}

pub(super) fn maple_current(c: &mut Canvas, t: f32) {
    for i in 0..5 {
        // Wind carries the leaf from the branch. Its fall slows on contact
        // with the water, where the current carries it left through the pool.
        let p = (t / 22. + i as f32 / 5.).fract();
        let origin = 736. + 248. * seed(i);
        let landing = 534. + 190. * seed(i + 11);
        let a = 1.62 * t + i as f32;
        let age = (p / 0.34).min(1.);
        let drift = ((p - 0.34) / 0.66).max(0.);
        let x = origin - 260. * age - 763. * drift + 34. * (PI * age).sin() * a.cos();
        let y = 234.
            + (landing - 234.) * age
            + 17. * (PI * age).sin() * (a * 1.3).sin()
            + 276. * drift.powi(2);
        if drift > 0. && drift < 0.19 {
            ripple(c, (origin - 260., landing), 99., 0.44, drift / 0.19, 0.62);
        }
        if drift > 0. {
            ripple(
                c,
                (x, y),
                50.,
                0.42,
                (0.42 * t + i as f32 / 5.).fract(),
                0.45,
            );
        }
        let angle = 4. * age + drift * TAU * 0.66 + 0.65 * a.sin() * (1. - 0.9 * age);
        let opacity = (p * 25.).min(1.) * ((1. - p) * 12.).min(1.);
        maple(c, x, y, angle, 14. + 9. * seed(i + 78), opacity);
    }
    // Short broken highlights in the white water.
    for i in 0..62 {
        let p = (t * 0.32 + seed(i)).fract();
        let x = 1368. - 614. * p + 126. * (seed(i + 77) - 0.5);
        let y = 410. + 317. * p + (seed(i + 28) - 0.5) * 66. + 36. * (TAU * p).sin();
        glow(
            c,
            x,
            y,
            3. + 6. * seed(i + 58),
            fade(PEARL, (p * PI).sin() * 0.88),
        );
    }
}
