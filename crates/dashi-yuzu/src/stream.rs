//! Maple Current. One curving channel carries the streaks of foam, the ripples
//! where a leaf touches down, and the leaf itself as it floats out of view.
use crate::paint::*;

const FOAM: u32 = 0xfff2cb;
fn current(u: f32, v: f32) -> V {
    let x = 1590. - 1114. * u + 142. * (u * TAU - 0.7).sin();
    let w = 1. - 0.23 * (TAU * u * 1.6).sin();
    V(x + v * w, 32. + 1052. * u + 0.35 * v)
}

pub fn plate(p: &mut Sheet) {
    p.wash(if p.night {
        &[0x061523, 0x0c3542, 0x0c2637]
    } else {
        &[0x032932, 0x0a5361, 0x0d7376]
    });
    p.glow(V(573., 596.), 780., 616., 0x55bea4, 0.26);
    for i in 0..154 {
        let at = V(rand(i) * 1460., rand(i + 567) * 883.);
        let r = 49. + 193. * rand(i + 442);
        let line = points::<31>(|u| at + oval(u * 2.67 + rand(i + 399) * TAU, r, r * 0.56));
        p.line(&line, 1.1, ink(0x9ceac0, 0.085));
    }
    for i in 0..80 {
        let v = 7.4 * (i as f32 - 40.);
        let w = 11. + rand(i + 57) * 43.;
        let c = if i % 3 == 0 { 0xceefd3 } else { 0x20aeaa };
        let ch = points::<86>(|u| current(u * 1.44 - 0.21, v + 34. * (u * 9. + i as f32).sin()));
        p.line(&ch, w, ink(c, 0.24 * (1. - v.abs() / 304.)));
    }
}
fn stones(p: &mut Sheet) {
    for (i, (x, y, r)) in [
        (1550., 550., 237.),
        (1378., 623., 123.),
        (1580., 821., 288.),
        (1220., 918., 185.),
        (897., 382., 154.),
        (768., 434., 85.),
        (1022., 247., 116.),
        (603., 626., 58.),
    ]
    .into_iter()
    .enumerate()
    {
        rock(p, V(x, y), r, i as u32);
    }
}

fn rock(p: &mut Sheet, v: V, r: f32, index: u32) {
    let pt = |x: f32, y: f32| v.xy(x * r, y * r);
    p.disk(v.xy(0., r * 0.24), r * 1.13, r * 0.67, ink(0x042132, 0.48));
    let k = rand(index) * 0.3;
    let a = pt(-1., 0.12);
    let b = pt(-0.65, -0.55 + k);
    let c = pt(-0.07, -0.83);
    let d = pt(0.72, -0.47);
    let e = pt(1., 0.17);
    let f = pt(0.4, 0.48);
    let g = pt(-0.51, 0.44);
    let top = pt(-0.22, -0.24 + k);
    p.grad(
        &chain(&[a, b, c, d, e, f, g]),
        c,
        f,
        &[0x204251, 0x071d29, 0x12333a],
    );
    p.poly(&[a, b, c, d, top], p.pick(0x506460, 0x233a47));
    p.poly(
        &[b, c, d, top, pt(-0.44, -0.32)],
        p.pick(0x798574, 0x344c59),
    );
    p.poly(&[a, top, pt(-0.38, 0.21), g], 0x203a40);
    p.line(&[a, b, c, pt(0.33, -0.63)], 2.2, ink(FOAM, 0.61));
    for i in 0..17 {
        let w = rand(i + index) * 0.37;
        let z = pt(-0.33 + w * 1.7, -0.64 + rand(i + 8) * 0.26);
        p.line(
            &[z, z.xy(-r * w * 0.86, 0.22 * r)],
            0.6 + 1.4 * rand(i),
            ink(0x051e27, 0.5),
        );
    }
}

fn maple(p: &mut Sheet, v: V, r: f32, a: f32, tone: u32) {
    let mut edge = Vec::with_capacity(44);
    let mut veins = Vec::new();
    for i in -3i32..=3 {
        let d = polar(a + i as f32 * 0.756) * (r * (1. - 0.113 * i.abs() as f32));
        let w = d.normal();
        edge.extend([
            v + d * 0.30 - w * 0.122,
            v + d * 0.57 - w * 0.224,
            v + d * 0.53 - w * 0.15,
            v + d * 0.79 - w * 0.128,
            v + d * 0.728 - w * 0.074,
            v + d,
            v + d * 0.64 + w * 0.133,
            v + d * 0.658 + w * 0.164,
            v + d * 0.33 + w * 0.116,
        ]);
        veins.push(d);
    }
    edge.push(v);
    p.line(&[v - polar(a) * (0.68 * r), v], 1.6, tone);
    p.grad(
        &chain(&edge),
        v.xy(0., -r),
        v.xy(0., r),
        &[mix(tone, 0xffce44, 0.53), tone, mix(tone, 0x680b22, 0.38)],
    );
    for d in veins {
        p.line(&[v, v + d * 0.87], 0.45 + r / 130., ink(0xffd464, 0.69));
    }
}

pub fn draw(p: &mut Sheet, t: f32) {
    for i in 0..94 {
        let f = (rand(i + 317) + t / TAU).fract();
        let v = 377. * (rand(i + 76) - 0.5);
        let ch = points::<21>(|k| {
            current(
                1.54 * f - 0.29 + k * 0.174,
                v + 7. * (TAU * k + rand(i) * 35.).sin(),
            )
        });
        let w = 0.78 + 5. * rand(i + 900).powi(3);
        p.line(&ch, w, ink(FOAM, 0.37 + 0.54 * rand(i + 126)));
        if i % 2 == 0 {
            p.disk(ch[20], w, w * 0.79, FOAM);
        }
    }
    stones(p);
    for i in 0..6 {
        let age = (t / TAU + i as f32 / 6. + 0.04).fract();
        let lane = rand(i + 5) * 232. - 134.;
        let landing = current(0.32, lane);
        let u = (age / 0.31).min(1.);
        let flow = (age - 0.31).max(0.) / 0.69;
        let air = V(872. + 303. * rand(i + 88), 157.);
        let at = if age < 0.31 {
            air + (landing - air) * u
                + V(77. * (u * PI * 3.).sin(), 20. * (u * TAU).cos() * (1. - u))
        } else {
            current(0.32 + 0.79 * flow, lane)
        };
        if flow > 0. && flow < 0.174 {
            let r = 1. + 650. * flow;
            p.stroke(
                &ellipse(landing, r, r * 0.54),
                1.7,
                ink(FOAM, 0.83 * (1. - flow / 0.174)),
            );
        }
        let size = (22. + 14. * rand(i + 208)) * (u * 7.).min(1.);
        if size > 0.1 {
            p.disk(
                at.xy(2., 7. + 48. * (1. - u)),
                size,
                size * 0.59,
                ink(0x10333c, 0.35 * u),
            );
            maple(p, at, size, 4.2 * u + flow * 4. + i as f32, 0xef3a0e);
        }
    }
    branch(p, t);
}

fn branch(p: &mut Sheet, t: f32) {
    let bend = |u: f32| 18. * u * (3. * t + 2. * u).sin() + 8. * u * (5. * t + u * 6.).sin();
    let wood = 0x191b23;
    for j in 0..3 {
        let pos = |u: f32| {
            V(
                1622. - (908. - 123. * j as f32) * u,
                98. - 134. * j as f32
                    + u * (159. + 47. * j as f32)
                    + 35. * (6. * u).cos()
                    + bend(u),
            )
        };
        for i in 0..21 {
            let f = i as f32 / 21.;
            p.line(&[pos(f), pos(f + 0.05)], 47. - 43. * f, wood);
        }
        maple(p, pos(1.), 76., 2.25 + 0.01 * bend(1.), 0xeb4311);
        for i in 0..19 {
            let f = rand(i + 67 * j);
            let v = pos(f);
            let a = 1.46 + 3.1 * rand(i + 347 * j);
            let r = 46. + 55. * rand(159 + i + j);
            let tip = v + polar(a) * (52. + 93. * rand(i + 19));
            p.line(&[v, tip], 3.6, wood);
            let c = [0xd1270d, 0xfd570a, 0xe53e05, 0xa91516, 0xf88a0d][((j * 19 + i) % 5) as usize];
            maple(
                p,
                tip,
                r,
                a + bend(f) * 0.009,
                p.pick(c, mix(c, 0x521838, 0.24)),
            );
        }
    }
}
