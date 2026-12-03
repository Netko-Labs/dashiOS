//! Drawing a title bar, or a unified window's lights, as an image.

use smithay::{
    backend::{allocator::Fourcc, renderer::element::memory::MemoryRenderBuffer},
    utils::Transform,
};

use super::{
    CONTROLS_WIDTH, Decor, FIRST_LIGHT_X, HOVER_SCALE, LIGHT_STEP, Look, Part,
    colors::{Palette, palette},
};
use crate::render::{
    canvas::{Canvas, Rgba},
    text::Text,
};

/// A control's shape: width, height, corner radius (logical px).
pub(super) fn shape(part: Part) -> (f32, f32, f32) {
    match part {
        Part::Close => (12.0, 12.0, 6.0),
        Part::Minimize => (14.0, 5.0, 2.5),
        _ => (11.0, 11.0, 3.0),
    }
}

/// The pebble the shapes sleep in (M4, D1192): 64 × 22, a pill, round the
/// middle shape, so from 8 to 72 (inside a unified window's 76 corner).
pub(super) const PEBBLE: (f32, f32) = (64.0, 22.0);
const PEBBLE_X: f32 = FIRST_LIGHT_X + LIGHT_STEP;
/// The glyph on a lit shape: its strokes, and how far its × or arrow
/// reaches from the shape's center (logical px, before the hover's growth).
const GLYPH_STROKE: f32 = 1.3;
const GLYPH_REACH: f32 = 2.2;

/// How a shape is drawn: asleep in ink (faint behind a window not in
/// front), or reached: lit in its own colour, grown, with its glyph.
pub(super) fn shown(part: Part, look: &Look, colors: &Palette, lit: Rgba) -> (Rgba, f32, bool) {
    if look.hover == Some(part) {
        (lit, HOVER_SCALE, true)
    } else if look.active {
        (colors.rest, 1.0, false)
    } else {
        (colors.idle_light, 1.0, false)
    }
}

/// A lit shape's glyph: × on close, an arrow out on zoom; the bar is its own.
fn glyph(canvas: &mut Canvas, part: Part, center: (f32, f32), px: f32, color: Rgba) {
    let (cx, cy) = center;
    let (d, stroke) = (GLYPH_REACH * px, GLYPH_STROKE * px);
    match part {
        Part::Close => {
            canvas.line((cx - d, cy - d), (cx + d, cy + d), stroke, color);
            canvas.line((cx - d, cy + d), (cx + d, cy - d), stroke, color);
        }
        Part::Zoom => {
            canvas.line((cx - d, cy + d), (cx + d, cy - d), stroke, color);
            canvas.line((cx + d, cy - d), (cx, cy - d), stroke, color);
            canvas.line((cx + d, cy - d), (cx + d, cy), stroke, color);
        }
        _ => {}
    }
}

/// Draw `look` (a bar, or a unified window's lights).
pub(crate) fn draw(look: &Look, text: &mut Text) -> MemoryRenderBuffer {
    let s = look.scale.max(1);
    let colors = palette(look.dark, look.active);
    let size = look.decor.image_size(look.width, look.row);
    let (width, height) = (size.w, size.h);
    let mut canvas = Canvas::new(width * s, height * s);
    if look.decor == Decor::Standard {
        canvas.fill_top_rounded(colors.bar, (look.radius * s) as f32);
        canvas.bottom_line(colors.line);
    }
    let unit = s as f32;
    let middle = (height * s) as f32 / 2.0;
    // The pebble: milk by day, smoke by night, its edge the line; half there behind a window not in front.
    let (pw, ph) = (PEBBLE.0 * unit, PEBBLE.1 * unit);
    canvas.rounded_rect(PEBBLE_X * unit, middle, pw, ph, ph / 2.0, colors.pebble);
    canvas.rounded_ring(PEBBLE_X * unit, middle, pw, ph, ph / 2.0, unit, colors.edge);
    let controls = [
        (Part::Close, colors.close),
        (Part::Minimize, colors.minimize),
        (Part::Zoom, colors.zoom),
    ];
    for (index, (part, lit)) in controls.into_iter().enumerate() {
        let (color, grow, has_glyph) = shown(part, look, &colors, lit);
        let (w, h, r) = shape(part);
        let px = unit * grow;
        let cx = (FIRST_LIGHT_X + LIGHT_STEP * index as f32) * unit;
        canvas.rounded_rect(cx, middle, w * px, h * px, r * px, color);
        if has_glyph {
            glyph(&mut canvas, part, (cx, middle), px, colors.glyph);
        }
    }
    if look.decor == Decor::Standard && !look.title.is_empty() {
        let margin = (CONTROLS_WIDTH + 8) * s;
        let right = canvas.width - margin;
        text.draw_centered(
            &mut canvas,
            &look.title,
            13.0 * s as f32,
            colors.text,
            margin,
            right,
        );
    }
    MemoryRenderBuffer::from_slice(
        &canvas.pixels,
        Fourcc::Abgr8888,
        (canvas.width, canvas.height),
        s,
        Transform::Normal,
        None,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::render::titlebar::{BAR_HEIGHT, UNIFIED_HEIGHT};

    #[test]
    fn the_shapes_sleep_in_ink_and_only_the_one_reached_lights() {
        let look = |active: bool, hover: Option<Part>| Look {
            decor: Decor::Unified,
            width: 600,
            title: String::new(),
            active,
            dark: false,
            radius: 10,
            scale: 1,
            hover,
            row: UNIFIED_HEIGHT,
        };
        let red = palette(false, true).close;
        let rest = palette(false, true);
        assert_eq!(
            shown(Part::Close, &look(true, None), &rest, red),
            (rest.rest, 1.0, false),
            "at rest: ink, no glyph"
        );
        assert_eq!(
            shown(Part::Close, &look(true, Some(Part::Close)), &rest, red),
            (red, HOVER_SCALE, true),
            "reached: its colour, grown, its glyph"
        );
        assert_eq!(
            shown(Part::Zoom, &look(true, Some(Part::Close)), &rest, rest.zoom),
            (rest.rest, 1.0, false),
            "its neighbours stay asleep"
        );
        let behind = palette(false, false);
        assert_eq!(
            shown(Part::Minimize, &look(false, None), &behind, behind.minimize),
            (behind.idle_light, 1.0, false),
            "a window not in front: faint"
        );
        assert!(behind.pebble.3 < rest.pebble.3, "its pebble half there");
        // By night zoom is success's deep tone, so its white arrow reads.
        assert_eq!(
            palette(true, true).zoom,
            crate::render::canvas::Rgba::hex(0x33ab00)
        );
    }

    #[test]
    fn the_pebble_holds_the_three_shapes_inside_the_lights_image() {
        let (w, h) = PEBBLE;
        let (left, right) = (
            FIRST_LIGHT_X + LIGHT_STEP - w / 2.0,
            FIRST_LIGHT_X + LIGHT_STEP + w / 2.0,
        );
        assert!(left >= 0.0 && right <= CONTROLS_WIDTH as f32);
        assert!(h <= BAR_HEIGHT as f32);
        for (index, part) in [Part::Close, Part::Minimize, Part::Zoom]
            .into_iter()
            .enumerate()
        {
            let (sw, _, _) = shape(part);
            let cx = FIRST_LIGHT_X + LIGHT_STEP * index as f32;
            assert!(cx - sw * HOVER_SCALE / 2.0 > left && cx + sw * HOVER_SCALE / 2.0 < right);
        }
    }
}
