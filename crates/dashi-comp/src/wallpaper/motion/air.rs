//! A small flock banking over the clouds, and blossom on the breeze.

use std::f32::consts::{PI, TAU};

use super::{Canvas, Rgba, fade, glow, seed};

pub(super) fn cloud_ferry(c: &mut Canvas, t: f32) {
    // Two staggered groups, with a glide between beats. Shoulder, elbow and
    // wingtip turn in sequence. The far birds have less contrast and a shorter span.
    for i in 0..8 {
        let depth = seed(i + 37);
        let flight = (t * (0.028 + 0.006 * depth) + 0.14 * seed(i) + 0.45 * (i % 2) as f32).fract();
        let phase = t * 1.32 + i as f32 * 3.4;
        let beat = (phase * 5.).sin() * (phase.sin() + 0.42).clamp(0., 1.);
        let size = 6. + depth * 9.;
        let x = -38. + flight * 1752.;
        let y = 136.
            + 180. * seed(i + 73)
            + 54. * (flight * TAU).cos()
            + 9. * (0.6 * phase).sin()
            + beat * 1.6;
        let ink = fade(Rgba(40, 53, 105, 255), 0.46 + 0.42 * depth);
        let bank = 0.24 * (phase * 0.75).sin();
        let base = (x, y);
        for side in [-1., 1.] {
            let up = 0.15 + 0.47 * beat + side * bank;
            let elbow = (x + side * size * 0.46, y - size * (0.2 + up * 0.65));
            let tip = (
                x + side * size * (1. - 0.22 * beat.abs()),
                y - size * (up + 0.13 * (phase * 5. - 0.7).sin()),
            );
            c.line(base, elbow, size * 0.18, ink);
            c.line(elbow, tip, size * 0.095, ink);
        }
        c.line(
            (x - size * 0.16, y + 0.5),
            (x + size * 0.2, y - 0.5),
            size * 0.2,
            ink,
        );
    }
    // A gleam runs down the cable, catching at the red car.
    let p = ((t + 3.) / 7.5).fract();
    let x = 1652. - 376. * p;
    let y = 456. + 137. * p - 13. * p.powi(6);
    glow(c, x, y, 20., fade(Rgba(255, 235, 172, 155), (PI * p).sin()));
    glow(
        c,
        1272.,
        607.,
        36.,
        fade(Rgba(255, 219, 148, 85), 0.55 + 0.45 * (t * 1.8).cos()),
    );
}

pub(super) fn orchard(c: &mut Canvas, t: f32) {
    let sun = Rgba(255, 240, 160, 255);
    for i in 0..32 {
        let p = seed(i + 29) * TAU;
        let x = 90. + 1510. * seed(i + 11) + (t * 0.55 + p).cos() * 21.;
        let y = 110. + 745. * seed(i + 135) + (t * 0.78 + p).sin() * 12.;
        glow(
            c,
            x,
            y,
            25. + 43. * seed(i + 85),
            fade(sun, 0.074 + 0.068 * (p + t * 1.1).sin()),
        );
    }
    // Small ivory petals tumble away from the flowering branch. The lit and
    // shaded halves close to a hairline as a petal turns edge on.
    for i in 0..26 {
        let depth = seed(i + 88);
        let p = (seed(i) + t * (0.043 + depth * 0.046)).fract();
        let a = t * (1.2 + depth) + TAU * seed(i + 56);
        let x = 480. + 1220. * seed(i + 159) - 600. * p + 58. * a.sin() + 21. * (t * 0.7).sin();
        let y = -30. + 1001. * p + 17. * (a * 1.8).cos();
        let angle = 0.83 * a;
        let len = 3. + 7. * depth;
        let dx = len * angle.cos();
        let dy = len * angle.sin();
        let width = len * (0.12 + 0.82 * (a * 1.4).sin().abs());
        let shade = fade(Rgba(180, 112, 43, 100), depth);
        c.line(
            (x - dx * 0.6 + 2., y - dy * 0.6 + 3.),
            (x + dx * 0.4 + 2., y + dy * 0.4 + 3.),
            width,
            shade,
        );
        c.line(
            (x - dx * 0.55, y - dy * 0.55),
            (x + dx * 0.5, y + dy * 0.5),
            width,
            Rgba(255, 231, 169, 212),
        );
        c.line(
            (x - dx * 0.9, y - dy * 0.9),
            (x + dx * 0.18, y + dy * 0.18),
            width * 0.62,
            Rgba(255, 255, 231, 239),
        );
    }
}
