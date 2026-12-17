//! Cloud Ferry. A cabin swings from a sagging line.
//! Successive banks of cloud drift at different rates in front of the peaks.
use crate::paint::*;
const SUN: u32 = 0xfff5cd;
const NAVY: u32 = 0x192944;

pub fn plate(p: &mut Sheet) {
    p.wash(if p.night {
        &[0x131a45, 0x3c5489, 0xd68082, 0x583c67]
    } else {
        &[0x235cae, 0x62afdb, 0xffc7a0, 0xe4837e]
    });
    let sun = V(475., 354.);
    p.glow(sun, 520., 520., 0xffd992, 0.48);
    p.disk(sun, 69., 69., SUN);
    if p.night {
        stars(p, 355., 280);
    }
    for i in 0..6 {
        ridge(
            p,
            572. + i as f32 * 62.,
            147.,
            i,
            mix(p.pick(0xba94a0, 0x614876), NAVY, i as f32 / 5.),
        );
    }
    for i in 0..65 {
        let at = V(1600. * rand(128 + i), 180. + rand(i + 31) * 468.);
        let len = 15. + 134. * rand(i);
        p.poly(
            &[at, at.xy(len, -3.), at.xy(len * 1.6, 0.)],
            ink(SUN, rand(i + 96) * 0.5),
        );
    }
}

pub fn ridge(p: &mut Sheet, base: f32, h: f32, i: u32, color: u32) {
    let k = 7.5 * i as f32;
    let mut path = points::<401>(|f| {
        let s = f * 9. + k;
        let y = 0.55 * s.sin()
            + 0.26 * (s * 2.7).sin()
            + 0.16 * (s * 4.8).sin()
            + 0.06 * (s * 13.1).sin()
            + 0.025 * (s * 30.).cos();
        V(f * 1610. - 5., base + h * y)
    })
    .to_vec();
    path.extend([V(1604., 920.), V(-5., 920.)]);
    p.grad(
        &chain(&path),
        V(0., base - h),
        V(0., base + h),
        &[color, mix(color, 0xf3c1b0, 0.29)],
    );
}

pub fn stars(p: &mut Sheet, limit: f32, count: u32) {
    for i in 1..count {
        let at = V(1600. * rand(i), limit * rand(i + 802));
        let r = 0.44 + 1.37 * rand(i + 13).powi(4);
        p.disk(at, r, r, ink(SUN, 0.25 + 0.75 * rand(i + 99)));
    }
}

pub fn cloud(p: &mut Sheet, at: V, w: f32, h: f32, shade: [u32; 3], seed: u32) {
    // Overlapping scallops, lit on the upper rim and split by bands of mist.
    for j in 0..4 {
        let n = seed + 96 * j;
        let k = j as f32;
        let y = at.1 - h * 0.12 * (3. - k);
        let mut b = start(V(at.0 - w, y));
        let count = 10 + j;
        for i in 0..count {
            let f = (i as f32 + 0.5) / count as f32;
            let x = at.0 + w * (2. * f - 1.);
            let dx = w / count as f32;
            let fall = (PI * f).sin().powi(2);
            let peak = y - fall * h * (0.41 + rand(n + i) * 0.34) * (1. - 0.17 * k);
            let r = dx * (0.52 + 0.7 * rand(n + 19 + i)) * fall;
            b = b
                .c(
                    V(x - dx * 0.98, peak + 0.27 * r),
                    V(x - dx * 0.29, peak - r),
                    V(x + dx * 0.39, peak - r * 0.68),
                )
                .q(
                    V(x + dx * 1.13, peak - r * 0.05),
                    V(x + dx, peak + r * 0.29),
                );
        }
        let edge = b
            .q(V(at.0 + w * 1.06, y), V(at.0 + w, y))
            .q(at.xy(0., h * 0.038), V(at.0 - w, y))
            .path();
        let a = V(at.0, y - h * (0.75 - 0.14 * k));
        p.grad(
            &edge,
            a,
            V(at.0, at.1 + 4.),
            &[mix(shade[0], shade[1], 0.17 * k), shade[1], shade[2]],
        );
        p.stroke(&edge, 1.1, ink(shade[0], 0.53));
    }
    for i in 0..12 {
        let x = at.0 + (rand(i + seed) - 0.5) * 1.8 * w;
        let y = at.1 - rand(i + 39) * h * 0.26;
        let dx = rand(i + 11) * w * 0.62;
        p.poly(
            &[V(x - dx, y), V(x, y - h * 0.016), V(x + dx, y)],
            ink(shade[0], 0.52),
        );
    }
}

fn cable(x: f32) -> f32 {
    565. - 0.275 * x + 0.00009 * x * (1600. - x)
}

pub fn draw(p: &mut Sheet, t: f32) {
    let hues = if p.night {
        [0xf4af9e, 0x826699, 0x374579]
    } else {
        [0xfff1cc, 0xffb093, 0xb87794]
    };
    for (i, (x, y, w, h)) in [
        (268., 740., 500., 84.),
        (1370., 675., 645., 338.),
        (764., 717., 386., 171.),
    ]
    .into_iter()
    .enumerate()
    {
        cloud(
            p,
            V(x + 42. * (t + i as f32).sin(), y),
            w,
            h,
            hues,
            437 + i as u32,
        );
    }
    let rope = points::<81>(|u| {
        let x = -5. + 1610. * u;
        V(x, cable(x))
    });
    p.line(&rope, 3., NAVY);
    {
        let phase = (t / TAU + 0.66).fract();
        let x = phase * 1850. - 125.;
        cabin(p, V(x, cable(x)), 0.055 * (t * 5.).sin());
    }
    let far = if p.night {
        [0xb37a97, 0x4d4c7b, 0x1b264b]
    } else {
        [0xffe4ac, 0xe8928d, 0x845d8a]
    };
    for (i, (x, y, w, h)) in [
        (172., 883., 591., 219.),
        (1155., 900., 764., 281.),
        (536., 972., 703., 210.),
        (1590., 975., 646., 427.),
    ]
    .into_iter()
    .enumerate()
    {
        cloud(
            p,
            V(x + 64. * (t * 2. + i as f32).cos(), y),
            w,
            h,
            far,
            190 + i as u32,
        );
    }
    for i in 0..7 {
        let f = (0.068 * rand(i) + t / TAU + 0.22).fract();
        let x = -104. + 1808. * f;
        let y = 182. + 72. * rand(i + 67) + 40. * (TAU * f).cos();
        let beat = (9. * t + i as f32).cos() * (2. * t + i as f32).sin().max(0.);
        let wing = 12. + 7. * rand(i + 43);
        for s in [-1., 1.] {
            let tip = V(x + s * wing, y - (0.19 + 0.75 * beat) * wing);
            p.fill(
                &start(V(x, y))
                    .q(V(x + s * 6., y - 11. - beat * 5.), tip)
                    .q(V(x + s * 6., y - 7. - beat * 5.), V(x, y + 2.))
                    .path(),
                NAVY,
            );
        }
    }
}

fn cabin(p: &mut Sheet, at: V, angle: f32) {
    let u = polar(angle);
    let v = u.normal();
    let q = |x: f32, y: f32| at + u * x + v * y;
    let boxy =
        |x: f32, y: f32, w: f32, h: f32| [q(x, y), q(x + w, y), q(x + w, y + h), q(x, y + h)];
    let rail = polar((-0.131 - 0.00018 * at.0).atan());
    p.line(&[at - rail * 30., at + rail * 30.], 7., NAVY);
    for s in [-1., 1.] {
        p.disk(at + rail * (s * 20.), 6.2, 6.2, NAVY)
    }
    p.line(&[at, q(0., 20.), q(-13., 32.), q(-13., 50.)], 6., NAVY);
    let car = start(q(-77., 68.))
        .q(q(-75., 48.), q(-51., 48.))
        .to(q(51., 48.))
        .q(q(75., 48.), q(77., 68.))
        .to(q(77., 132.))
        .q(q(77., 150.), q(59., 150.))
        .to(q(-59., 150.))
        .q(q(-77., 150.), q(-77., 132.))
        .to(q(-77., 68.))
        .path();
    p.grad(
        &car,
        q(-75., 70.),
        q(78., 110.),
        &[0xff742f, 0xe2381c, 0xa11521],
    );
    p.stroke(&car, 2., NAVY);
    p.poly(&boxy(-75., 108., 150., 5.), SUN);
    p.line(&[q(-60., 48.), q(60., 48.)], 7., NAVY);
    for i in 0..4 {
        let x = -69. + i as f32 * 35.;
        p.poly(&boxy(x, 63., 31., 40.), NAVY);
        p.grad(
            &chain(&boxy(x + 2., 65., 27., 36.)),
            q(x, 65.),
            q(x, 100.),
            &[0x163454, p.pick(0x77b4cd, 0xffbb60)],
        );
        p.poly(
            &[
                q(x + 8., 65.),
                q(x + 17., 65.),
                q(x + 2., 93.),
                q(x + 2., 75.),
            ],
            ink(SUN, 0.39),
        );
    }
    p.line(&[q(-36., 62.), q(-36., 147.)], 1.7, NAVY);
    p.line(&[q(0., 62.), q(0., 147.)], 1.7, NAVY);
    p.disk(q(49., 129.), 9., 9., SUN);
    p.line(&[q(-59., 151.), q(59., 151.)], 5., NAVY);
}
