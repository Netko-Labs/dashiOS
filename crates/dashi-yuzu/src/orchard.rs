//! Orchard. All stems share a wind field. The heavier fruits lag the twigs.
use crate::{paint::*, sky};

pub fn plate(p: &mut Sheet) {
    p.wash(if p.night {
        &[0x11253b, 0x305359, 0x948859]
    } else {
        &[0x9bb596, 0xf5dc94, 0xffebc3]
    });
    let at = V(376., 312.);
    p.glow(at, 632., 632., 0xffdd88, 0.45);
    if p.night {
        sky::stars(p, 534., 155)
    }
    p.disk(at, 141., 141., p.pick(0xfff1be, 0xffdc92));
    for i in 0..5 {
        let col = mix(
            p.pick(0xe0b975, 0x465966),
            p.pick(0x477566, 0x092d37),
            i as f32 / 4.,
        );
        sky::ridge(p, 684. + 72. * i as f32, 170., i + 2, col);
    }
    p.glow(V(241., 731.), 660., 278., p.pick(0xffebbc, 0x6c957d), 0.36);
}
fn leaf(p: &mut Sheet, at: V, a: f32, len: f32, tone: u32) {
    let d = polar(a) * len;
    let w = d.normal() * 0.25;
    let tip = at + d - w * 0.32;
    let shape = start(at)
        .c(at + d * 0.36 + w, at + d * 0.6 + w * 0.78, tip)
        .c(at + d * 0.61 - w * 0.35, at + d * 0.25 - w * 1.47, at)
        .path();
    p.grad(
        &shape,
        at,
        tip,
        &[mix(tone, 0x001e24, 0.4), tone, mix(tone, 0xb1c665, 0.31)],
    );
    let mid = |f: f32| at + d * f - w * (0.32 * f * f);
    p.fill(
        &start(at)
            .q(at + d * 0.5, tip)
            .c(at + d * 0.61 - w * 0.35, at + d * 0.25 - w * 1.47, at)
            .path(),
        ink(0x09242a, 0.28),
    );
    p.stroke(
        &start(at).q(at + d * 0.5, tip).path(),
        1.1,
        ink(0xffe482, 0.68),
    );
    for i in 1..7 {
        let f = i as f32 * 0.112;
        for sign in [-1., 1.] {
            let end = mid(f + 0.147) + w * (sign * 0.44 * ((f + 0.17) * PI).sin());
            p.stroke(
                &start(mid(f)).q(mid(f + 0.13), end).path(),
                0.75,
                ink(0xf9e88c, 0.39),
            );
        }
    }
}
fn fruit(p: &mut Sheet, at: V, r: f32) {
    let path = chain(&points::<111>(|u| {
        at + oval(TAU * u, r, r * 0.91)
            * (1. + 0.01 * (TAU * u * 10.).cos() + 0.016 * (TAU * u * 6.).sin())
    }));
    p.grad(
        &path,
        at.xy(-r * 0.57, -r),
        at.xy(r * 0.58, r),
        if p.night {
            &[0xffd766, 0xee8d0b, 0xa0320e, 0x652e18]
        } else {
            &[0xffeb79, 0xffca16, 0xff8a04, 0xbc3a0a]
        },
    );
    for i in 0..315 {
        let pos = at + oval(rand(i + 139) * TAU, r, r * 0.9) * (rand(i + 11).sqrt() * 0.963);
        let c = if i % 3 == 0 { 0xfffea9 } else { 0x9f4110 };
        p.disk(
            pos,
            0.6 + rand(i) * 1.89,
            1.56,
            ink(c, 0.22 + 0.37 * rand(i + 94)),
        );
    }
    let crown = at.xy(0., -r * 0.88);
    for i in 0..5 {
        let angle = TAU * i as f32 / 5.;
        let tip = crown + oval(angle, r * 0.22, r * 0.099);
        p.fill(
            &start(crown)
                .q(crown.xy(11., -12.), tip)
                .q(crown.xy(-14., 6.), crown)
                .path(),
            0x647331,
        );
    }
}

pub fn draw(p: &mut Sheet, t: f32) {
    let wind = |u: f32| 0.061 * (3. * t + u).cos() + 0.024 * (7. * t + u * 1.4).sin();
    let branch = |u: f32| {
        V(
            1678. - 1082. * u,
            36. + 133. * u + 209. * u * u + 151. * (PI * u).sin() + 419. * u * wind(u),
        )
    };
    let twig = |u: f32| {
        V(
            1520. - 716. * u,
            130. + 45. * u + 63. * (u * PI).sin() + 191. * u * wind(u),
        )
    };
    let green = p.pick(0x447046, 0x2c5844);
    let dark = p.pick(0x183e34, 0x0d2831);
    for i in 0..13 {
        let u = rand(131 + i);
        let x = 1578. - 740. * u;
        leaf(
            p,
            V(x, -83.),
            1.8 + 0.39 * (i as f32).sin() + wind(u * 4.),
            182. + 108. * rand(i + 71),
            green,
        );
    }
    for i in 0..54 {
        let a = i as f32 / 54.;
        let b = (i + 1) as f32 / 54.;
        p.line(&[branch(a), branch(b)], 37. - 34. * a, dark);
        p.line(&[twig(a), twig(b)], 16. - 12. * a, dark);
    }
    leaf(p, twig(1.), 3.68 + wind(2.), 157., green);
    leaf(p, twig(0.89), 2.9 + wind(2.), 179., dark);
    leaf(p, branch(0.87), 3.89 + wind(3.), 219., green);
    for (u, a, l) in [
        (0.83, 2.39, 239.),
        (0.93, 2.72, 186.),
        (0.71, 0.96, 207.),
        (0.41, 1.38, 194.),
        (0.1, 1.41, 235.),
        (0.05, 2., 290.),
    ] {
        leaf(p, branch(u), a + wind(u * 4.) * 1.7, l, green);
    }
    for (u, r, len) in [(0.69, 124., 137.), (0.21, 150., 148.), (0.40, 181., 238.)] {
        let at = branch(u);
        let v = at + polar(1.68 + wind(u - 0.3)) * len;
        p.line(&[at, v], 7., dark);
        fruit(p, v.xy(0., 0.88 * r), r);
        leaf(p, at + (v - at) * 0.83, 2.74 + wind(3.), r * 0.87, green);
        leaf(p, at, 2.47 + wind(u * 4.), r * 1.37, dark);
        leaf(p, at, 1.13 + wind(u * 4.), r * 1.12, green);
    }
    leaf(p, twig(0.32), 0.84 + wind(2.), 231., dark);
    leaf(p, twig(0.7), 2.59 + wind(4.), 168., green);
    bird(p, twig(0.60), t);
    for i in 0..16 {
        let f = (t / TAU + rand(i + 19)).fract();
        let at = V(
            451. + rand(i + 13) * 1015. - 452. * f + 51. * (5. * t + i as f32).sin(),
            1000. * f - 53.,
        );
        let d = polar(3. * t + i as f32) * 13.;
        p.fill(
            &start(at - d)
                .q(at + d.normal(), at + d)
                .q(at - d.normal(), at - d)
                .path(),
            ink(0xfffbe4, 0.85),
        );
    }
}

fn bird(p: &mut Sheet, perch: V, t: f32) {
    let base = perch.xy(0., -52.);
    let q = |x: f32, y: f32| base.xy(x, y);
    let head = q(-57., -35. + 12. * (t * 3.).sin().powi(5));
    let black = 0x222e29;
    for x in [-19., 14.] {
        let foot = perch.xy(x - 5., 3.);
        p.line(&[q(x, 16.), foot, foot.xy(-13., 4.)], 4., black);
    }
    let tail = q(194., 4. + 13. * (t * 4.).sin());
    p.poly(
        &[q(23., -19.), tail, tail.xy(-9., 15.), q(27., 13.)],
        0x334638,
    );
    let back = start(head.xy(-36., 19.))
        .q(q(-23., -83.), q(120., 4.))
        .q(q(-59., 107.), head.xy(-36., 19.))
        .path();
    p.grad(
        &back,
        q(0., -39.),
        q(0., 48.),
        &[0x7b8a25, 0xa9ae44, 0xfff7df, 0xe0bd81],
    );
    p.grad(
        &ellipse(head, 39., 36.),
        head.xy(0., -24.),
        head.xy(0., 36.),
        &[0x808c23, 0x9daa28, 0xe0d87b],
    );
    p.poly(
        &[head.xy(-32., -1.), head.xy(-76., 13.), head.xy(-30., 11.)],
        black,
    );
    let eye = head.xy(-10., -4.);
    let h = 11.2 * (1. - (t * 5.).sin().max(0.).powi(58));
    p.disk(eye, 11., h + 1., 0xfffae2);
    p.disk(eye, 7.7, h * 0.7 + 1., black);
    if h > 6. {
        p.disk(eye.xy(-2., -3.), 2., 2., 0xfff9dc);
    }
    let wing = start(q(-15., -19.))
        .q(q(19., -47.), q(120., 5.))
        .q(q(3., 36.), q(-15., -19.))
        .path();
    p.grad(
        &wing,
        q(13., -28.),
        q(74., 21.),
        &[0xabb440, 0x566624, 0x233b30],
    );
    for i in 0..5 {
        let x = i as f32 * 9.;
        p.stroke(
            &start(q(10. + x, -9.))
                .q(q(34. + x, 9.), q(72. + x, 6.))
                .path(),
            1.5,
            ink(0xe2ce66, 0.66),
        );
    }
}
