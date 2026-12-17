//! Starfisher. A pale humpback hanging in the Milky Way. The flukes sweep
//! vertically, with a delayed, shallower roll in the pectoral fins.
use crate::{paint::*, sky};

const GOLD: u32 = 0xffdf8c;
const MILK: u32 = 0xfff0cd;

pub fn plate(p: &mut Sheet) {
    p.wash(if p.night {
        &[0x060d20, 0x152249, 0x39436a]
    } else {
        &[0x10184e, 0x334888, 0x9989ba]
    });
    p.glow(V(1130., 315.), 640., 500., 0x709ff9, 0.27);
    for i in 0..95 {
        let x = 1750. * rand(i + 20) - 50.;
        let pt = V(x, 741. - 0.39 * x + 230. * (rand(i + 951) - 0.5));
        p.glow(pt, 158., 118., p.pick(0xf7beea, 0x6ca4ef), 0.053);
    }
    sky::stars(p, 865., 1140);
    for i in 0..2050 {
        let x = 1700. * rand(i + 219);
        let pt = V(
            x,
            740. - 0.38 * x + 423. * (rand(i + 160) - 0.5) * rand(i + 176),
        );
        p.disk(pt, 0.81, 0.81, ink(MILK, rand(i + 278) * 0.87));
    }
    let at = V(1178., 245.);
    p.glow(at, 275., 275., GOLD, 0.26);
    let moon = start(at.xy(-38., -86.))
        .c(at.xy(61., -54.), at.xy(44., 80.), at.xy(-54., 68.))
        .c(at.xy(92., 140.), at.xy(142., -73.), at.xy(-38., -86.))
        .path();
    p.grad(&moon, at.xy(0., -80.), at.xy(0., 80.), &[MILK, 0xffc263]);
}

fn star(p: &mut Sheet, v: V, r: f32) {
    let x = V(r, 0.);
    let y = V(0., r * 1.48);
    let flare = start(v - x)
        .q(v, v + y)
        .q(v, v + x)
        .q(v, v - y)
        .q(v, v - x)
        .path();
    p.glow(v, 3. * r, 3. * r, GOLD, 0.21);
    p.fill(&flare, MILK);
}

pub fn draw(p: &mut Sheet, t: f32) {
    for i in 1..87 {
        let q = V(rand(i + 258) * 1600., rand(i + 37) * 790.);
        let size = (0.9 + (3. * t + i as f32).sin()).max(0.1);
        star(p, q, 0.8 + size * (1. + 3. * rand(i).powi(4)));
    }
    let f = ((2. * t / TAU + 0.94).fract() * 4.).min(1.);
    if f < 1. {
        let v = V(596. - 478. * f, 93. + 298. * f);
        let tail = V(190., -118.) * (PI * f).sin();
        p.poly(&[v.xy(-1., -1.), v + tail, v.xy(1., 1.)], ink(MILK, 0.81));
        star(p, v, 6. * (PI * f).sin());
    }
    let c = if p.night {
        [0x9881a1, 0x3a4678, 0x192044]
    } else {
        [0xf3c4c3, 0x888ec5, 0x405396]
    };
    sky::cloud(p, V(1517. + 76. * t.sin(), 887.), 667., 421., c, 289);
    whale(p, t);
    for (i, (x, y, h)) in [(135., 942., 242.), (878., 1007., 253.), (1654., 957., 284.)]
        .into_iter()
        .enumerate()
    {
        sky::cloud(
            p,
            V(x + 53. * (t + i as f32).cos(), y),
            707.,
            h,
            c,
            67 + i as u32,
        );
    }
}

fn whale(p: &mut Sheet, t: f32) {
    let pitch = 0.13 + 0.078 * (2. * t).sin();
    let u = polar(pitch);
    let o = V(617. + 60. * t.cos(), 326. + 39. * (2. * t - 0.7).sin());
    let q = |x: f32, y: f32| o + u * x + u.normal() * y;
    let beat = 83. * (3. * t).sin();
    let end = q(738., 15. + beat);
    let tip = q(836., -122. + beat + 39. * (3. * t + 0.7).cos());
    let pearl = p.pick(0xffefd0, 0xd9d6c7);
    let blue = p.pick(0x6886b6, 0x46597f);
    // Far fin, flukes, then the dorsum, belly and pleats.
    let far = start(q(179., 85.))
        .q(q(230., 225.), q(412., 279. + 25. * (3. * t).sin()))
        .q(q(362., 209.), q(292., 61.))
        .path();
    p.fill(&far, blue);
    let fluke = start(end)
        .q(end.xy(13., -101.), tip)
        .c(tip.xy(-16., 42.), end.xy(103., -23.), end.xy(37., 4.))
        .q(end.xy(122., 7.), end.xy(147., 78.))
        .q(end.xy(64., 83.), end)
        .path();
    p.grad(&fluke, tip, end.xy(120., 90.), &[pearl, 0xe2be92, blue]);
    p.stroke(&fluke, 1.6, GOLD);
    let shape = start(o)
        .c(q(37., -54.), q(229., -92.), q(420., -31.))
        .q(q(509., -6.), q(533., -32.))
        .q(q(530., -14.), q(545., -10.))
        .c(q(661., 18.), q(710., beat - 16.), end.xy(18., -8.))
        .c(q(661., 74. + beat), q(520., 162.), q(295., 169.))
        .c(q(124., 185.), q(-32., 64.), o)
        .path();
    p.grad(
        &shape,
        q(150., -80.),
        q(150., 168.),
        &[pearl, 0xe9c498, blue, 0x344679],
    );
    p.stroke(&shape, 2., GOLD);
    let belly = start(q(-3., 25.))
        .c(q(109., 84.), q(313., 45.), q(411., 57.))
        .q(q(491., 64.), q(632., 51. + beat * 0.63))
        .q(q(372., 217.), q(163., 150.))
        .q(q(33., 105.), q(-3., 25.))
        .path();
    p.grad(
        &belly,
        q(100., 39.),
        q(133., 165.),
        &[pearl, 0xdebd96, blue],
    );
    for i in 0..13 {
        let k = i as f32 / 13.;
        let fold = start(q(1. + 12. * k, 26. + 33. * k))
            .c(
                q(94., 83. + 81. * k),
                q(240., 56. + 139. * k),
                q(433. - 132. * k, 61. + 100. * k),
            )
            .path();
        p.stroke(&fold, 1.45, ink(0x30406b, 0.68));
    }
    for i in 0..179 {
        let x = 79. + 432. * rand(i);
        let y = 11. - 52. * rand(i + 289) + 30. * (x / 513.).powi(2);
        p.disk(q(x, y), 1.1 + 1.7 * rand(i + 3), 1.06, ink(MILK, 0.74));
    }
    p.disk(q(178., 33.), 7., 6.6, 0x343753);
    p.disk(q(180., 31.), 2., 2., GOLD);
    near_fin(p, t, q, blue, pearl);
}

fn near_fin(p: &mut Sheet, t: f32, q: impl Fn(f32, f32) -> V, blue: u32, pearl: u32) {
    let fin = q(549., 292. + 61. * (3. * t - 1.2).sin());
    let wing = start(q(253., 57.))
        .c(q(368., 33.), fin.xy(-131., -41.), fin)
        .c(fin.xy(-66., 38.), q(285., 171.), q(253., 57.))
        .path();
    p.grad(&wing, q(253., 54.), fin, &[blue, 0xc3b7ad, pearl]);
    p.stroke(&wing, 1.6, pearl);
    for j in 0..8 {
        let y = j as f32 * 6.;
        p.stroke(
            &start(q(279. + y, 78. + y))
                .q(q(405., 177. + y), fin.xy(-26. - y, 2.))
                .path(),
            1.,
            ink(MILK, 0.37),
        );
    }
}
