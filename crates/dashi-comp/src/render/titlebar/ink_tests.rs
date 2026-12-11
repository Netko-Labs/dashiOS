//! The shapes' ink against what is under them (D1546).

use super::*;
use crate::render::titlebar::colors::palette;

/// A backdrop of one colour.
fn flat(rgb: u32) -> Backdrop {
    let l = luminance((rgb >> 16) as u8, (rgb >> 8) as u8, rgb as u8);
    Backdrop {
        dark_end: l,
        light_end: l,
    }
}

fn ratio(ink: Rgba, rgb: u32) -> f64 {
    worst(ink, flat(rgb))
}

#[test]
fn luminance_and_contrast_are_wcag_s() {
    assert!((luminance(255, 255, 255) - 1.0).abs() < 1e-9);
    assert!(luminance(0, 0, 0).abs() < 1e-9);
    assert!((contrast(1.0, 0.0) - 21.0).abs() < 1e-9);
    // The reviewers' number: the day's sub on Toasti's Dark glass.
    let sub = luminance(0x62, 0x65, 0x7c);
    let glass = luminance(0x6d, 0x6c, 0x6c);
    assert!((contrast(sub, glass) - 1.10).abs() < 0.01);
}

#[test]
fn a_window_in_its_mode_keeps_its_shapes() {
    // Ristretto's own bars and Toasti's own grounds, in the desktop's mode: nothing changes.
    for (dark, ground) in [
        (false, 0xffffff),
        (false, 0xf3ede4),
        (true, 0x000000),
        (true, 0x0e0e13),
    ] {
        let own = palette(dark, true);
        assert_eq!(
            pick(dark, flat(ground)),
            Ink {
                rest: own.rest,
                faint: own.idle_light
            },
            "{ground:06x}"
        );
    }
}

#[test]
fn an_app_in_the_other_mode_gets_the_other_mode_s_shapes() {
    // Toasti in Dark on a Light desktop, its graphite sidebar: the night's sub.
    let ink = pick(false, flat(0x2c2c2e));
    assert_eq!(ink.rest, palette(true, true).rest);
    assert!(ratio(ink.rest, 0x2c2c2e) >= FLOOR);
    // Toasti in Light on a Dark desktop: the day's.
    assert_eq!(pick(true, flat(0xf3ede4)).rest, palette(false, true).rest);
}

#[test]
fn dark_glass_gets_milk_shapes_at_three_to_one_or_more() {
    // 67-lights-follow/07: Toasti's Dark glass. Neither sub reads there; milk does.
    for dark in [false, true] {
        let ink = pick(dark, flat(0x6d6c6c));
        assert_eq!(ink.rest, PALE, "dark: {dark}");
        assert!(ratio(ink.rest, 0x6d6c6c) >= 4.5);
        assert_eq!(ink.faint, Rgba(0xf4, 0xf5, 0xf8, FAINT_ALPHA));
    }
}

#[test]
fn every_flat_ground_gets_three_to_one() {
    // Milk or smoke between them reach 3:1 on any one colour (their crossing is about 3.7:1).
    for grey in (0..=255u32).step_by(5) {
        for dark in [false, true] {
            let rgb = grey << 16 | grey << 8 | grey;
            let ink = pick(dark, flat(rgb));
            assert!(ratio(ink.rest, rgb) >= FLOOR, "{rgb:06x} dark: {dark}");
        }
    }
}

#[test]
fn a_backdrop_half_black_half_white_gets_the_nearest() {
    let split = Backdrop {
        dark_end: 0.0,
        light_end: 1.0,
    };
    let ink = pick(false, split);
    let best = [PALE, DEEP]
        .into_iter()
        .chain([palette(false, true).rest, palette(true, true).rest])
        .map(|rest| worst(rest, split))
        .fold(0.0, f64::max);
    assert!((worst(ink.rest, split) - best).abs() < 1e-9);
}

#[test]
fn the_backdrop_leaves_out_the_shapes() {
    // A 76 × 38 area at scale 1: grey, the shapes' band painted white (as if lit and grown).
    let (w, h) = (76, 38);
    let mut rgba = vec![0u8; (w * h * 4) as usize];
    for y in 0..h {
        for x in 0..w {
            let i = ((y * w + x) * 4) as usize;
            let shape = (11..69).contains(&x) && (11..28).contains(&y);
            let v = if shape { 255 } else { 0x6d };
            rgba[i..i + 4].copy_from_slice(&[v, v, v, 255]);
        }
    }
    let read = backdrop(&rgba, w, h, 1.0).expect("a backdrop");
    let grey = luminance(0x6d, 0x6d, 0x6d);
    assert!((read.dark_end - grey).abs() < 1e-9);
    assert!((read.light_end - grey).abs() < 1e-9);
    // Too short a buffer reads nothing.
    assert_eq!(backdrop(&rgba[..40], w, h, 1.0), None);
}
