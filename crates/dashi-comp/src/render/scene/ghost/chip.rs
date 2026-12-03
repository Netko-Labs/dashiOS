//! The snap ghost's chip (M1): a pill at the slot's foot with a small map of the screen's zones, the one the
//! window lands in filled in the rim's colour, then the zone's name and its keys, in the shell's words. Drawn
//! once per zone, mode and scale, on the bar's ground and in its words (titlebar.rs `bar_colours`).

use smithay::{
    backend::{allocator::Fourcc, renderer::element::memory::MemoryRenderBuffer},
    utils::{Logical, Point, Rectangle, Transform},
};

use super::{CHIP_LIFT, Chip};
use crate::{
    render::{
        canvas::{Canvas, Rgba},
        titlebar::bar_colours,
    },
    state::Dashi,
    wm::{ChipKey, GhostLook},
};

/// The chip's measures (logical): its height, padding, the map's size, the gaps, the words' sizes.
const HEIGHT: f64 = 32.0;
const PAD: f64 = 10.0;
const MAP: (f64, f64) = (36.0, 22.0);
const GAP: f64 = 10.0;
const LABEL: f32 = 13.0;
const KEYS: f32 = 12.0;

/// How opaque the chip's ground is: glass-like, the slot's picture faint through it.
const GROUND: u8 = 0xeb;

fn rgba([r, g, b, a]: [f32; 4]) -> Rgba {
    let byte = |v: f32| (v.clamp(0.0, 1.0) * 255.0).round() as u8;
    Rgba(byte(r), byte(g), byte(b), byte(a))
}

/// The zones on the same screen as zone `index`, as fractions of that screen's union (the map's rects), and which is it.
fn map_of(state: &Dashi, index: usize) -> Vec<(Rectangle<f64, Logical>, bool)> {
    let Some(target) = state.zones.zones.get(index).map(|zone| zone.frame) else {
        return Vec::new();
    };
    let middle = target.loc.to_f64() + target.size.to_f64().downscale(2.0).to_point();
    let screen = state
        .space
        .outputs()
        .filter_map(|output| state.space.output_geometry(output))
        .find(|geometry| geometry.to_f64().contains(middle));
    let on_screen: Vec<_> = state
        .zones
        .zones
        .iter()
        .enumerate()
        .filter(|(_, zone)| screen.is_none_or(|screen| screen.overlaps(zone.frame)))
        .map(|(at, zone)| (zone.frame, at == index))
        .collect();
    let Some(union) = on_screen
        .iter()
        .map(|(frame, _)| *frame)
        .reduce(|a, b| a.merge(b))
    else {
        return Vec::new();
    };
    let (w, h) = (
        f64::from(union.size.w.max(1)),
        f64::from(union.size.h.max(1)),
    );
    on_screen
        .into_iter()
        .map(|(frame, chosen)| {
            let x = f64::from(frame.loc.x - union.loc.x) / w;
            let y = f64::from(frame.loc.y - union.loc.y) / h;
            let fraction = Rectangle::new(
                (x, y).into(),
                (f64::from(frame.size.w) / w, f64::from(frame.size.h) / h).into(),
            );
            (fraction, chosen)
        })
        .collect()
}

/// Draws the chip for zone `index` (none when the shell named it nothing), at `s` pixels a point.
fn draw(
    state: &mut Dashi,
    index: usize,
    ghost: &GhostLook,
    s: i32,
) -> Option<(MemoryRenderBuffer, f64)> {
    let zone = state.zones.zones.get(index)?;
    let (label, keys) = (
        zone.label.clone().unwrap_or_default(),
        zone.keys.clone().unwrap_or_default(),
    );
    if label.is_empty() && keys.is_empty() {
        return None;
    }
    let map = map_of(state, index);
    let [bar, text, sub, line] = bar_colours(state.chrome_style.dark);
    let px = f64::from(s);
    let label_w = f64::from(state.text.width(&label, LABEL * s as f32)) / px;
    let keys_w = f64::from(state.text.width(&keys, KEYS * s as f32)) / px;
    let width =
        PAD + MAP.0 + GAP + label_w + if keys.is_empty() { 0.0 } else { GAP + keys_w } + PAD + 2.0;
    let mut canvas = Canvas::new((width * px).ceil() as i32, (HEIGHT * px) as i32);
    let (cw, ch) = (canvas.width as f32, canvas.height as f32);
    canvas.rounded_rect(
        cw / 2.0,
        ch / 2.0,
        cw,
        ch,
        ch / 2.0,
        Rgba(bar.0, bar.1, bar.2, GROUND),
    );
    canvas.rounded_ring(cw / 2.0, ch / 2.0, cw, ch, ch / 2.0, px as f32, line);
    // The map: every zone's outline on the screen's shape, the one it lands in filled.
    let (mx, my) = (PAD * px, (HEIGHT - MAP.1) / 2.0 * px);
    let (mw, mh) = (MAP.0 * px, MAP.1 * px);
    let at = |r: Rectangle<f64, Logical>| -> (f32, f32, f32, f32) {
        let (x, y) = (mx + r.loc.x * mw, my + r.loc.y * mh);
        let (w, h) = (r.size.w * mw, r.size.h * mh);
        (
            (x + w / 2.0) as f32,
            (y + h / 2.0) as f32,
            w as f32,
            h as f32,
        )
    };
    for (rect, chosen) in map.iter().filter(|(_, chosen)| *chosen) {
        let (cx, cy, w, h) = at(*rect);
        let _ = chosen;
        canvas.rounded_rect(cx, cy, w, h, 2.0 * px as f32, rgba(ghost.rim));
    }
    for (rect, _) in &map {
        let (cx, cy, w, h) = at(*rect);
        canvas.rounded_ring(cx, cy, w, h, 2.0 * px as f32, px as f32, sub);
    }
    let left = ((PAD + MAP.0 + GAP) * px) as i32;
    let label_right = left + (label_w * px).ceil() as i32 + 2;
    state.text.draw_centered(
        &mut canvas,
        &label,
        LABEL * s as f32,
        text,
        left,
        label_right,
    );
    if !keys.is_empty() {
        let keys_left = label_right + (GAP * px) as i32;
        state.text.draw_centered(
            &mut canvas,
            &keys,
            KEYS * s as f32,
            sub,
            keys_left,
            keys_left + (keys_w * px).ceil() as i32 + 2,
        );
    }
    let buffer = MemoryRenderBuffer::from_slice(
        &canvas.pixels,
        Fourcc::Abgr8888,
        (canvas.width, canvas.height),
        s,
        Transform::Normal,
        None,
    );
    Some((buffer, width))
}

/// The chip for zone `index` under a slot at `slot` (global logical), drawn once and kept while nothing it shows changes.
pub(super) fn chip(
    state: &mut Dashi,
    index: usize,
    ghost: &GhostLook,
    slot: Rectangle<f64, Logical>,
    scale: smithay::utils::Scale<f64>,
) -> Option<Chip> {
    let s = scale.x.ceil().max(1.0) as i32;
    let key = ChipKey {
        zone: index,
        dark: state.chrome_style.dark,
        scale: s,
        rim: ghost.rim.map(f32::to_bits),
    };
    let fresh = state
        .zones
        .cache
        .chip
        .as_ref()
        .is_none_or(|(known, _, _)| *known != key);
    if fresh {
        let (buffer, width) = draw(state, index, ghost, s)?;
        state.zones.cache.chip = Some((key, buffer, width));
    }
    let (_, buffer, width) = state.zones.cache.chip.as_ref()?;
    let at = Point::from((
        slot.loc.x + (slot.size.w - width) / 2.0,
        slot.loc.y + slot.size.h - CHIP_LIFT - HEIGHT,
    ));
    Some((buffer.clone(), at))
}
