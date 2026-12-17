//! Pads sit on the surface, above the fish.
use super::*;

pub(super) fn draw(p: &mut Sheet) {
    for (x, y, r, a) in [
        (50., 845., 150., -0.7),
        (274., 904., 105., -1.4),
        (92., 649., 67., 0.4),
        (1258., -52., 140., 2.1),
        (1515., 211., 96., 2.8),
        (1610., -16., 192., 2.3),
        (1435., 54., 119., 1.13),
    ] {
        lily(p, V(x, y), r, a);
    }
    lotus(p, V(1473., 130.), 0.89);
}

fn lily(p: &mut Sheet, at: V, r: f32, angle: f32) {
    let tip = |f: f32| {
        let a = angle + 0.16 + f * (TAU - 0.32);
        at + oval(a, r, r * 0.86) * (1. + 0.02 * (5. * a).cos() + 0.014 * (13. * a).cos())
    };
    p.disk(at.xy(2., 12.), r, r * 0.86, ink(0x021c24, 0.51));
    let mut rim = points::<85>(tip).to_vec();
    rim.push(at);
    let shape = chain(&rim);
    p.grad(
        &shape,
        at.xy(-r, -r),
        at.xy(r, r),
        &[
            p.pick(0xb3b569, 0x537d68),
            p.pick(0x41775a, 0x23514c),
            0x0b3840,
        ],
    );
    p.stroke(&shape, 1.4, ink(0xf3d886, 0.56));
    for i in 0..23 {
        let end = tip((i as f32 + 0.4) / 23.);
        let ray = end - at;
        let m = at + ray * 0.6 + ray.normal() * 0.04;
        p.stroke(&start(at).q(m, end).path(), 1., ink(0xe7dc83, 0.28));
        for side in [-1., 1.] {
            p.stroke(
                &start(m)
                    .q(
                        m + ray * 0.18,
                        end - ray * 0.11 + ray.normal() * (0.08 * side),
                    )
                    .path(),
                0.72,
                ink(0xe0c87b, 0.23),
            );
        }
    }
    p.disk(at, r * 0.05, r * 0.04, 0xd4b561);
}

fn lotus(p: &mut Sheet, at: V, size: f32) {
    for i in 0..26 {
        let a = i as f32 * 2.4;
        let dir = oval(a, 1., 0.7) * size * (89. - i as f32 * 2.5);
        let tip = at + dir;
        let petal = start(at)
            .q(at + dir * 0.42 + dir.normal() * 0.49, tip)
            .q(at + dir * 0.51 - dir.normal() * 0.48, at)
            .path();
        p.grad(
            &petal,
            at,
            tip,
            &[
                0xc4725f,
                p.pick(0xf9b698, 0xc98888),
                p.pick(0xfff7df, 0xe1c0b9),
            ],
        );
        p.stroke(&petal, 0.9, ink(0xfff2b9, 0.8));
    }
    p.disk(at, 13., 9., 0xf6ab34);
}
