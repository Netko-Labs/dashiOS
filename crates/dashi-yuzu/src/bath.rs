//! Saffron Bath. A slow breath lifts the animal, its ears and the little
//! yuzu together. Reflections, displaced water and steam follow at the surface.
use crate::{paint::*, sky, station::reflect};

const SNOW: u32 = 0xfff3db;
const INK: u32 = 0x34202b;
const WATER: f32 = 603.;

pub fn plate(p: &mut Sheet) {
    p.wash(if p.night {
        &[0x182043, 0x36517c, 0xb7a5aa, 0x163647]
    } else {
        &[0x7595ab, 0xe6c5a4, 0xffe2b7, 0x739d99]
    });
    let sun = V(456., 240.);
    p.glow(sun, 340., 340., 0xffe1a1, 0.41);
    p.disk(sun, 78., 78., SNOW);
    for i in 0..3 {
        let color = mix(
            p.pick(0x948e92, 0x2f436f),
            p.pick(0x446974, 0x131e3d),
            i as f32 * 0.5,
        );
        sky::ridge(p, 342. + 92. * i as f32, 161., i + 5, color);
    }
    for i in 0..56 {
        let x = rand(i + 104) * 1760.;
        let h = 47. + rand(i) * 181. + (x - 987.).abs() * 0.076;
        pine(p, V(x, 568. + 14. * rand(i + 147)), h, i);
    }
    p.glow(V(684., 525.), 1200., 154., SNOW, 0.49);
    for i in 0..14 {
        let v = V(1600. * rand(i + 7), 575.);
        let r = 85. + rand(i + 13) * 101.;
        p.disk(v, r, r * 0.29, p.pick(0x344f58, 0x132641));
        p.disk(
            v.xy(-0.04 * r, -0.177 * r),
            r * 0.88,
            r * 0.194,
            p.pick(0xffeed1, 0xc6c8de),
        );
    }
}

fn pine(p: &mut Sheet, v: V, h: f32, i: u32) {
    let color = p.pick(0x304f5b, 0x162840);
    let top = v.xy(0., -h);
    p.line(&[top, v], 4., color);
    for j in 0..6 {
        let w = h * (0.058 + 0.021 * j as f32);
        let y = h * 0.128 * j as f32;
        let peak = top.xy(0., y);
        for side in [-1., 1.] {
            let edge = peak.xy(side * w, y * 0.04 + 0.18 * h);
            let b = peak.xy(0., 0.246 * h);
            let branch = start(peak)
                .q(edge.xy(-0.48 * side * w, -4.), edge)
                .q(edge.xy(-w * side * 0.3, 13.), b)
                .path();
            p.fill(&branch, color);
            let snow = start(peak)
                .q(edge.xy(-0.46 * side * w, -5.), edge)
                .q(edge.xy(-side * 5., 12.), peak.xy(0., h * 0.126))
                .path();
            p.fill(&snow, ink(SNOW, 0.55 + 0.36 * rand(i + j)));
        }
    }
}

fn capybara(p: &mut Sheet, at: V, t: f32) {
    let q = |x: f32, y: f32| at.xy(x, y);
    let gold = p.pick(0xf2a75b, 0xd28350);
    let fur = p.pick(0xa95b32, 0x8c472e);
    let chest = 0x583032;
    p.disk(q(55., 206.), 279., 165., chest);
    ear(p, q(86., -105.), 0.26, t);
    let head = start(q(-222., 70.))
        .c(q(-188., -18.), q(-105., -155.), q(41., -144.))
        .c(q(196., -145.), q(264., -33.), q(284., 130.))
        .q(q(176., 249.), q(-42., 213.))
        .q(q(-273., 188.), q(-222., 70.))
        .path();
    p.grad(
        &head,
        q(-90., -137.),
        q(124., 163.),
        &[gold, fur, 0xa14d2c, chest],
    );
    p.stroke(&head, 2.4, ink(0xf8c574, 0.76));
    for i in 1..534 {
        let x = -89. + 310. * rand(i + 96);
        let y = -90. + 199. * rand(i + 12);
        if ((x - 38.) / 199.).powi(2) + (y / 118.).powi(2) > 1. {
            continue;
        }
        let a = q(x, y);
        p.line(
            &[a, a.xy(3. + rand(i) * 6., 3. + rand(i + 17) * 8.)],
            1.7,
            ink(0xfbe5a8, 0.19 * rand(i + 16)),
        );
    }
    ear(p, q(161., -77.), 0.45, t);
    let nose = q(-151., 89.);
    p.grad(
        &ellipse(nose, 107., 102.),
        nose.xy(-61., -73.),
        nose.xy(48., 95.),
        &[0xa45938, 0x663132, 0x3b232d],
    );
    p.disk(nose.xy(-47., -51.), 41., 26., INK);
    p.disk(nose.xy(-54., -64.), 18., 4., ink(SNOW, 0.31));
    p.stroke(
        &start(nose.xy(-75., 31.))
            .q(nose.xy(-41., 48.), nose.xy(7., 23.))
            .path(),
        5.,
        INK,
    );
    for i in 0..3 {
        let y = i as f32 * 16. - 7.;
        p.stroke(
            &start(nose.xy(-12., y))
                .q(nose.xy(30., y - 8.), nose.xy(95., y + 15. * i as f32))
                .path(),
            1.65,
            ink(0xffdd92, 0.72),
        );
    }
    let lid = |x: f32| q(x, -7.);
    p.stroke(
        &start(lid(-68.))
            .q(q(-38., 12. + 5. * (t * 3.).sin()), lid(-7.))
            .path(),
        7.,
        INK,
    );
    p.glow(q(-17., 28.), 76., 34., 0xf78253, 0.47);
    for i in 0..3 {
        p.line(
            &[q(-36. + 13. * i as f32, 20.), q(-40. + 13. * i as f32, 32.)],
            3.,
            ink(0xffb478, 0.6),
        );
    }
    citrus(p, q(24. + 5. * (3. * t).cos(), -185.), t);
}

fn citrus(p: &mut Sheet, fruit: V, t: f32) {
    p.grad(
        &ellipse(fruit, 65., 53.),
        fruit.xy(-36., -46.),
        fruit.xy(26., 61.),
        &[0xffef72, 0xffb402, 0xd95510],
    );
    for i in 0..84 {
        let pos = fruit + oval(rand(i) * TAU, 62., 49.) * rand(i + 102).sqrt();
        p.disk(pos, 1.47, 1.76, ink(0x974a1a, 0.33));
    }
    let v = fruit.xy(0., -51.);
    let end = v.xy(81., -20. + 11. * (3. * t - 0.45).cos());
    p.line(&[v, v.xy(-6., -12.)], 6., 0x67532a);
    p.fill(
        &start(v).q(v.xy(28., -49.), end).q(v.xy(63., 14.), v).path(),
        0x436235,
    );
    p.line(&[v, end], 1.2, 0xaabf57);
}

fn ear(p: &mut Sheet, v: V, angle: f32, t: f32) {
    let d = polar(angle + 0.19 * (6. * t).cos().powi(9));
    let z = v + d.xy(0., -2.) * 12.;
    p.disk(z, 39., 46., 0xa65d33);
    p.disk(z, 29., 37., 0x643033);
    p.disk(z.xy(-8., 15.), 22., 20., INK);
}

pub fn draw(p: &mut Sheet, t: f32) {
    let at = V(1094. + 14. * (2. * t).cos(), 460. + 11. * (3. * t).sin());
    capybara(p, at, t);
    let blue = p.pick(0x407985, 0x183858);
    reflect(p, WATER, t, blue, 0.66);
    for i in 0..6 {
        let k = (t * 3. / TAU + i as f32 / 6.).fract();
        let v = V(at.0, WATER);
        let ring = chain(&points::<97>(|u| {
            v + oval(PI * u, 232. + k * 487., 12. + k * 116.)
        }));
        p.stroke(
            &ring,
            1.3 + 1.8 * (1. - k),
            ink(SNOW, 0.82 * (1. - k) * (k * 18.).min(1.)),
        );
    }
    for i in 0..11 {
        let f = (t * 2. / TAU + i as f32 / 11.).fract();
        let x = 692. + 78. * (t * 3. + f * 6.).sin() + 159. * rand(i + 35);
        p.glow(
            V(x, 635. - 498. * f),
            52. + 119. * f,
            104. + 85. * f,
            SNOW,
            0.19 * (PI * f).sin(),
        );
    }
    for i in 0..132 {
        let z = rand(i + 78);
        let v = V(
            1660. * rand(i) - 30. + 41. * (i as f32 + 2. * t).sin(),
            (rand(i + 411) + t / TAU * (1. + (i % 2) as f32)).fract() * 940. - 20.,
        );
        let r = 1.2 + 4. * z.powi(3);
        p.disk(v, r, r, ink(SNOW, 0.32 + 0.68 * z));
    }
}
