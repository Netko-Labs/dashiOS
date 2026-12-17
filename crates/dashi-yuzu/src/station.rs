//! Firefly Station. The last train slides behind the platform. Everything on
//! the bank, including each lit window, is reflected by the flooded fields.
use crate::{paint::*, sky};

const DARK: u32 = 0x081f2a;
const LAMP: u32 = 0xffb248;
const GOLD: u32 = 0xffed9c;

pub fn plate(p: &mut Sheet) {
    p.wash(if p.night {
        &[0x050d20, 0x143448, 0x235868, 0x092431]
    } else {
        &[0x0b2848, 0x237a83, 0xf29756, 0x234053]
    });
    sky::stars(p, 456., 620);
    let at = V(429., 224.);
    p.glow(at, 274., 274., 0xffef9c, 0.3);
    p.disk(at, 54., 54., 0xffecb8);
    for i in 0..4 {
        let c = mix(p.pick(0x387883, 0x214458), DARK, i as f32 / 3.);
        sky::ridge(p, 421. + i as f32 * 62., 139., i, c);
    }
    for i in 0..98 {
        let v = V(1600. * rand(i), 569. - 90. * rand(i + 14));
        p.disk(v, 1.2 + rand(i + 57), 1.3, ink(GOLD, 0.84));
    }
    for i in 0..8 {
        let x = i as f32 * 281. - 76.;
        let y = 336. + 23. * (i as f32).cos();
        p.line(&[V(x, y), V(x, 602.)], 7., DARK);
        p.line(&[V(x - 26., y + 8.), V(x + 26., y + 8.)], 5., DARK);
        for offset in [-21., 22.] {
            let v = V(x + offset, y + 5.);
            let end = V(v.0 + 281., 341. + 23. * (i as f32 + 1.).cos());
            p.stroke(&start(v).q(v.xy(148., 61.), end).path(), 1.35, DARK);
        }
    }
}

fn box_at(p: &mut Sheet, v: V, w: f32, h: f32, c: u32) {
    p.poly(&[v, v.xy(w, 0.), v.xy(w, h), v.xy(0., h)], c)
}
fn train(p: &mut Sheet, t: f32) {
    let x = 1930. - (t / TAU + 0.32).fract() * 3690.;
    let head = V(x, 550.);
    p.glow(head, 175., 79., LAMP, 0.62);
    p.poly(
        &[head.xy(0., -9.), head.xy(-269., 35.), head.xy(7., 11.)],
        ink(GOLD, 0.13),
    );
    for i in 0..4 {
        let at = head.xy(342. * i as f32, -93.);
        let hull = start(at.xy(0., 110.))
            .to(at.xy(0., 33.))
            .q(at, at.xy(30., 0.))
            .to(at.xy(324., 0.))
            .q(at.xy(336., 0.), at.xy(336., 12.))
            .to(at.xy(336., 110.))
            .path();
        p.grad(
            &hull,
            at,
            at.xy(0., 114.),
            &[0x90aca5, 0x365764, 0x102939, DARK],
        );
        box_at(p, at.xy(0., 67.), 336., 7., 0xd05e36);
        for j in 0..8 {
            let v = at.xy(18. + 39. * j as f32, 21.);
            box_at(p, v, 29., 37., DARK);
            p.grad(
                &chain(&[v.xy(2., 2.), v.xy(27., 2.), v.xy(27., 35.), v.xy(2., 35.)]),
                v,
                v.xy(0., 36.),
                &[GOLD, LAMP, 0xb95424],
            );
            if (j + i) % 3 == 0 {
                p.disk(v.xy(12., 27.), 6., 7., 0x5b3631);
                box_at(p, v.xy(5., 32.), 16., 4., 0x5b3631);
            }
        }
        p.line(&[at.xy(0., 110.), at.xy(345., 110.)], 9., DARK);
    }
    p.disk(head, 7., 9., GOLD);
}

fn platform(p: &mut Sheet, t: f32) {
    box_at(p, V(0., 579.), 1600., 74., DARK);
    p.line(&[V(0., 581.), V(1600., 581.)], 4., 0x687878);
    let c = V(1218., 441.);
    let lamp = 0.93 + 0.047 * (6. * t).cos() + 0.023 * (16. * t).sin();
    p.glow(c, 406., 298., LAMP, 0.46 * lamp);
    box_at(p, V(1041., 426.), 327., 150., 0x3c2926);
    for i in 0..17 {
        let at = V(1051. + i as f32 * 18., 439.);
        box_at(
            p,
            at,
            16.,
            137.,
            mix(0x482a24, 0xce6c27, rand(i + 36) * 0.57),
        );
        if (1..=6).contains(&i) {
            box_at(p, at.xy(0., 25.), 16., 47., LAMP);
        }
    }
    for x in [947., 1039., 1370., 1453.] {
        box_at(p, V(x, 415.), 16., 177., DARK);
        box_at(p, V(x + 3., 441.), 3., 147., 0xdf8634);
    }
    p.poly(
        &[
            V(878., 426.),
            V(1056., 337.),
            V(1392., 337.),
            V(1515., 426.),
        ],
        DARK,
    );
    for i in 0..29 {
        let x = 1059. + i as f32 * 11.6;
        p.line(&[V(x, 338.), V(903. + i as f32 * 21., 418.)], 3.5, 0x37515a);
    }
    p.line(&[V(883., 426.), V(1514., 426.)], 9., 0x101920);
    p.line(&[V(907., 432.), V(1492., 432.)], 3., 0xfc9942);
    box_at(p, V(908., 585.), 602., 24., 0x30404a);
    box_at(p, V(972., 584.), 475., 4., LAMP);
    for x in [1185., 1314.] {
        p.line(&[V(x, 561.), V(x, 586.)], 5., DARK);
    }
    box_at(p, V(1164., 543.), 169., 22., 0x542a1d);
    p.line(&[V(1164., 543.), V(1331., 543.)], 4., 0xf8bf55);
    p.glow(c, 149., 157., LAMP, lamp * 0.83);
    box_at(p, c.xy(-57., -4.), 114., 7., GOLD);
    p.glow(c.xy(0., 99.), 155., 76., LAMP, 0.31);
}

pub fn draw(p: &mut Sheet, t: f32) {
    train(p, t);
    platform(p, t);
    for i in 1..52 {
        let f = i as f32;
        let v = V(1540. * rand(i + 23), 356. + 263. * rand(i + 321)) + oval(t * 2. + f, 47., 36.);
        let flash = (0.5 + 0.5 * (t * (4. + (i % 5) as f32) + f).cos()).powi(3);
        p.glow(v, 27., 27., LAMP, 0.49 * flash);
        p.disk(v, 2.7, 2.7, ink(GOLD, flash));
    }
    reflect(p, 626., t, p.pick(0x164853, 0x0b2539), 0.62);
    for side in [0., 1320.] {
        for i in 1..110 {
            let v = V(side + rand(i) * 298., 918.);
            let tip = v.xy(
                79. * (3. * t + i as f32).sin() + 49.,
                -41. - rand(i + 20) * 171.,
            );
            let blade = start(v.xy(-4., 0.))
                .q(v.xy(0., -98.), tip)
                .q(v.xy(12., -96.), v.xy(5., 0.))
                .path();
            p.fill(&blade, mix(DARK, 0x577042, rand(i + 33) * 0.61));
            if i % 7 == 1 {
                p.stroke(
                    &start(tip).q(tip.xy(17., -28.), tip.xy(41., -24.)).path(),
                    5.,
                    0x8e7537,
                );
            }
        }
    }
}

/// Mirror successive scanlines in the surface, with a longer displaced
/// reflection in the foreground. Each wave completes a whole number of cycles.
pub fn reflect(p: &mut Sheet, level: f32, t: f32, hue: u32, mix_in: f32) {
    let row = crate::WIDTH as usize * 4;
    let pixels = p.canvas.data_mut();
    let horizon = (level * 1.2) as usize;
    let shade = [
        (hue >> 16) as i32,
        (hue >> 8 & 255) as i32,
        (hue & 255) as i32,
    ];
    for y in horizon..crate::HEIGHT as usize {
        let d = (y - horizon) as f32;
        let phase = rand(y as u32 / 3) * TAU;
        let wave = (phase + 3. * t + d * 0.125).sin();
        let src = horizon - 1 - (d * 0.72 + wave * d * 0.044) as usize;
        let shift = (wave * (2. + d * 0.13)) as i32;
        let k = (mix_in * 202. + wave * 27.) as i32;
        let (above, below) = pixels.split_at_mut(y * row);
        let mirrored = &above[src * row..(src + 1) * row];
        for (x, px) in below[..row].as_chunks_mut::<4>().0.iter_mut().enumerate() {
            let at = (x as i32 + shift).clamp(0, crate::WIDTH as i32 - 1) as usize * 4;
            for c in 0..3 {
                px[c] = ((i32::from(mirrored[at + c]) * k + shade[c] * (256 - k)) >> 8) as u8;
            }
        }
    }
    for i in 1..113 {
        let at = V(
            1600. * rand(i) + 14. * (t * 3. + i as f32).sin(),
            level + rand(i + 412) * (900. - level),
        );
        p.line(
            &[at, at.xy(4. + 66. * rand(i + 73), 0.)],
            1.2,
            ink(GOLD, 0.08 + 0.22 * rand(i + 83)),
        );
    }
}
