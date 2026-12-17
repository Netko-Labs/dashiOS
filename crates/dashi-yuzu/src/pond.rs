//! Tidepool. Two butterfly koi travel the same arc half a turn apart.
//! The tail and fins describe a wave travelling back from the shoulder.
mod lilies;

use crate::paint::*;

const PEARL: u32 = 0xffedc5;
pub fn plate(p: &mut Sheet) {
    p.wash(if p.night {
        &[0x061d28, 0x0a3441, 0x061321]
    } else {
        &[0x0b4849, 0x086268, 0x032b38]
    });
    p.glow(V(1090., 355.), 730., 740., p.pick(0x6ed6aa, 0x389b95), 0.46);
    p.glow(V(380., 240.), 700., 570., 0x061525, 0.47);
    for i in 0..600 {
        let a = TAU * rand(i + 37);
        let r = rand(i + 825) * 980.;
        let arc = points::<25>(|s| V(1075., 455.) + oval(a + s * 0.52, r, r * 0.94));
        p.line(
            &arc,
            0.45 + rand(i) * 1.4,
            ink(0x96cdad, 0.028 + 0.046 * rand(i + 8)),
        );
    }
    for i in 0..320 {
        let a = TAU * rand(i + 146);
        let at = V(1075., 455.) + polar(a) * (190. + rand(i + 17) * 470.);
        let size = 0.48 + rand(i + 5).powi(7) * 2.;
        p.disk(at, size, size * 0.85, ink(0xffcf73, rand(i) * 0.7));
    }
}
pub fn draw(p: &mut Sheet, t: f32) {
    for i in 0..2 {
        let fish = Fish {
            a: t - 0.44 + PI * i as f32,
            beat: t * 10. + 2.5 * i as f32,
            second: i == 1,
        };
        let head = fish.spine(0.);
        for j in 0..16 {
            let u = j as f32 / 16.;
            let r = fish.width(u) + 32.;
            p.glow(fish.spine(u).xy(6., 25.), r, r, 0x001722, 0.30);
        }
        p.glow(head, 140., 140., 0x061d28, 0.4);
        fish.fins(p);
        fish.body(p);
        fish.details(p);
        fish.wake(p);
    }
    for i in 0..4 {
        let f = (t * 3. / TAU + i as f32 / 4.).fract();
        let r = 13. + f * 181.;
        let at = V(1075., 455.);
        p.stroke(
            &ellipse(at, r, r * 0.94),
            1.,
            ink(0xffecaf, (1. - f) * 0.34),
        );
    }
    for i in 0..55 {
        let a = rand(i + 61) * TAU - t;
        let pt = V(1075., 455.) + oval(a, 1., 0.94) * (72. + 460. * rand(i + 6));
        let flash = (4. * t + 3. * a + 20. * i as f32).sin().max(0.).powi(4);
        p.glow(pt, 10., 10., PEARL, flash * 0.3);
        p.disk(pt, 1.7, 1.7, ink(PEARL, flash));
    }
    lilies::draw(p);
}

struct Fish {
    a: f32,
    beat: f32,
    second: bool,
}

impl Fish {
    fn spine(&self, u: f32) -> V {
        let a = self.a - u * 1.23;
        let r = 248. + 23. * (a * 2.).sin() + 29. * u * u * (self.beat - 4.7 * u).sin();
        V(1075., 455.) + oval(a, r, r * 0.94)
    }
    fn at(&self, u: f32, side: f32) -> V {
        let n = (self.spine(u - 0.001) - self.spine(u + 0.001))
            .normal()
            .unit();
        self.spine(u) + n * side
    }
    fn width(&self, u: f32) -> f32 {
        (1. - (-13. * u).exp()).sqrt()
            * (74. - 65. * u.powf(1.19))
            * (if self.second { 0.89 } else { 1. })
    }
    fn fins(&self, p: &mut Sheet) {
        for s in [-1., 1.] {
            // Fan of fine fin rays, with the longest streamers at the outer edge.
            for (root, length, w, offset) in [
                (0.94, 0.61, 70., 0.),
                (0.54, 0.34, 38., 27.),
                (0.21, 0.41, 68., 39.),
            ] {
                let ray = |u: f32, k: f32| {
                    if offset == 0. {
                        let h = self.beat - 4.65;
                        let tip = self.spine(root);
                        let axis = polar(self.a - root * 1.23 - PI * 0.5 - 0.14 + 0.16 * h.sin());
                        let travel = u * length * (0.59 + 0.41 * k);
                        let sway = travel * travel * (145. * (h - 3.1 * travel).cos() - 146.);
                        let fan = s
                            * (k * 9.
                                + w * u * (2. - u) * (0.06 + 0.94 * k)
                                + 14. * u * (u * 5. + h).sin());
                        return tip + axis * (travel * 306.) + axis.normal() * (fan + sway);
                    }
                    let flare = w * (0.22 + 0.78 * k) * (u * 2.35).sin();
                    let f = root + u * length * (0.44 + 0.56 * k);
                    self.at(
                        f,
                        s * (offset + flare + 9. * u * (self.beat + 5. * u + s).sin()),
                    )
                };
                let mut edge = points::<27>(|u| ray(u, 1.)).to_vec();
                edge.extend(points::<12>(|k| ray(1., 1. - k)));
                edge.extend(points::<25>(|u| ray(1. - u, 0.)));
                p.grad(
                    &chain(&edge),
                    ray(0., 0.),
                    ray(1., 1.),
                    &[ink(0xd5804a, 0.85), ink(PEARL, 0.76), ink(PEARL, 0.11)],
                );
                for i in 0..17 {
                    let k = i as f32 / 16.;
                    let line = points::<24>(|u| ray(u * (1. + 0.05 * (i as f32 * 4.).sin()), k));
                    p.line(&line, 0.84 + 0.8 * k, ink(PEARL, 0.28 + 0.58 * k));
                }
            }
        }
    }
    fn body(&self, p: &mut Sheet) {
        let mut body = points::<64>(|u| self.at(u, self.width(u))).to_vec();
        body.extend(points::<64>(|u| self.at(1. - u, -self.width(1. - u))));
        let outline = chain(&body);
        let ivory = p.pick(0xfff3cf, 0xe4d6b8);
        p.grad(
            &outline,
            self.spine(0.),
            self.spine(1.),
            &[ivory, 0xf4ce9b, ivory, 0xd19965],
        );
        let crimson = p.pick(0xe63b17, 0xd13418);
        let red = if self.second { 0xb41b0b } else { crimson };
        for (a, b, k) in [
            (0.029, 0.228, 0.09),
            (0.29, 0.49, -0.24),
            (0.52, 0.67, 0.33),
            (0.735, 0.90, -0.2),
        ] {
            let patch = points::<65>(|f| {
                let angle = f * TAU;
                let u = a + (b - a) * (0.5 + 0.498 * angle.sin());
                let bias = if self.second { -k * 1.3 } else { k };
                let side = bias
                    + 0.81 * angle.cos()
                    + 0.18 * (angle * 5. + a * 8.).sin()
                    + 0.037 * (angle * 16.).sin();
                self.at(u, self.width(u) * side.clamp(-0.997, 0.997))
            });
            p.grad(
                &chain(&patch),
                self.spine(a),
                self.spine(b),
                &[red, 0xff6c21, red],
            );
        }
        for s in [-1., 1.] {
            for i in 0..12 {
                let arc = points::<53>(|u| self.at(u, s * self.width(u) * (1. - i as f32 * 0.035)));
                p.line(&arc, 2.15, ink(0x742218, 0.23 - i as f32 * 0.018));
            }
        }
        p.stroke(&outline, 1.45, ink(0xffefa4, 0.91));
    }
    fn details(&self, p: &mut Sheet) {
        for j in 0..21 {
            let u = 0.24 + 0.031 * j as f32;
            let w = self.width(u);
            for i in -5..=5 {
                let y = (i as f32 + 0.5 * (j % 2) as f32) * w / 6.;
                let scale = start(self.at(u, y - w / 12.))
                    .q(self.at(u + 0.04, y), self.at(u, y + w / 12.))
                    .path();
                p.stroke(&scale, 0.86, ink(0xfff7cb, 0.55));
            }
        }
        for s in [-1., 1.] {
            let eye = self.at(0.091, s * self.width(0.091) * 0.87);
            p.disk(eye, 7.3, 7.3, 0xf4a944);
            p.disk(eye, 5.1, 5.1, 0x1a2024);
            p.disk(eye.xy(-1.5, -2.), 1.6, 1.6, PEARL);
            let lip = self.at(0.011, s * 15.);
            p.stroke(
                &start(lip)
                    .q(self.at(-0.05, s * 39.), self.at(0.07, s * 66.))
                    .path(),
                1.6,
                ink(PEARL, 0.89),
            );
            let gill = start(self.at(0.14, s * 49.))
                .q(self.at(0.26, s * 52.), self.at(0.21, s * 29.))
                .path();
            p.stroke(&gill, 2., ink(0x913922, 0.67));
        }
        for k in 1..9 {
            let fin = points::<21>(|u| self.at(0.32 + 0.5 * u, (PI * u).sin() * k as f32 * 2.6));
            p.line(&fin, 1.45, ink(PEARL, 0.73));
        }
    }
    fn wake(&self, p: &mut Sheet) {
        for i in 0..4 {
            let f = (self.beat / TAU + i as f32 / 4.).rem_euclid(1.);
            let past = Fish {
                a: self.a - f * 0.62,
                ..*self
            };
            let center = past.spine(0.11);
            for side in [-1., 1.] {
                let a = past.a + PI * 0.5;
                let arc = points::<30>(|u| center + polar(a + side * u * 1.68) * (51. + f * 104.));
                p.line(&arc, 1.1, ink(PEARL, (1. - f) * f * 1.16));
            }
        }
    }
}
