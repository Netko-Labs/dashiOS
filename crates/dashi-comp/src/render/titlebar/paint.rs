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

/// The glyph on a lit shape: its strokes, and how far its × or arrow
/// reaches from the shape's center (logical px, before the hover's growth).
const GLYPH_STROKE: f32 = 1.3;
const GLYPH_REACH: f32 = 2.2;
/// How far the arrow sits down and to the left of the shape's center (logical
/// px): its weight is in its head, up and right, so centred by its box it
/// reads high and right (D1451).
pub(super) const ARROW_NUDGE: f32 = 0.5;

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

/// Where a lit shape's glyph is centred, in device pixels: the shape's center
/// (on whole pixels, `draw`), and the arrow half a point down and left of it
/// (`unit`: one logical px; D1451).
pub(super) fn glyph_center(part: Part, (cx, cy): (f32, f32), unit: f32) -> (f32, f32) {
    if part == Part::Zoom {
        (cx - ARROW_NUDGE * unit, cy + ARROW_NUDGE * unit)
    } else {
        (cx, cy)
    }
}

/// A lit shape's glyph: × on close, an arrow out on zoom; the bar is its own.
fn glyph(
    canvas: &mut Canvas,
    part: Part,
    center: (f32, f32),
    (unit, grow): (f32, f32),
    color: Rgba,
) {
    let (cx, cy) = glyph_center(part, center, unit);
    let px = unit * grow;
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
    let canvas = paint(look, text);
    MemoryRenderBuffer::from_slice(
        &canvas.pixels,
        Fourcc::Abgr8888,
        (canvas.width, canvas.height),
        look.scale.max(1),
        Transform::Normal,
        None,
    )
}

/// `look` on a canvas at its scale.
fn paint(look: &Look, text: &mut Text) -> Canvas {
    let s = look.scale.max(1);
    let mut colors = palette(look.dark, look.active);
    if let Some(ink) = look.ink {
        colors.rest = ink.rest;
        colors.idle_light = ink.faint;
    }
    let size = look.decor.image_size(look.width, look.row);
    let (width, height) = (size.w, size.h);
    let mut canvas = Canvas::new(width * s, height * s);
    if look.decor == Decor::Standard {
        canvas.fill_top_rounded(colors.bar, (look.radius * s) as f32);
        canvas.bottom_line(colors.line);
    }
    let unit = s as f32;
    // On whole pixels: a toolbar strip of an odd height is a pixel short of half above (D1451).
    let middle = ((height * s) / 2) as f32;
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
            glyph(&mut canvas, part, (cx, middle), (unit, grow), colors.glyph);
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
    canvas
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::render::titlebar::UNIFIED_HEIGHT;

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
            ink: None,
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
        // By night zoom is success's deep tone, so its white arrow reads.
        assert_eq!(
            palette(true, true).zoom,
            crate::render::canvas::Rgba::hex(0x33ab00)
        );
    }

    #[test]
    fn the_shapes_sit_straight_on_the_bar_without_a_pebble() {
        // Asleep, nothing is drawn between the shapes: the bar's own white shows there.
        let look = Look {
            decor: Decor::Standard,
            width: 200,
            title: String::new(),
            active: true,
            dark: false,
            radius: 10,
            scale: 1,
            hover: None,
            row: UNIFIED_HEIGHT,
            ink: None,
        };
        let canvas = paint(&look, &mut Text::default());
        let at = |x: i32, y: i32| {
            let i = ((y * canvas.width + x) * 4) as usize;
            canvas.pixels[i..i + 4].to_vec()
        };
        for x in [10, 30, 50, 70] {
            assert_eq!(
                at(x, 14),
                vec![0xff, 0xff, 0xff, 0xff],
                "bar, not pebble, at {x}"
            );
        }
    }

    #[test]
    fn the_glyph_sits_on_whole_pixels_and_the_arrow_a_little_down_and_left() {
        // The × on the shape's center; the shapes' centers on whole pixels, even in a strip of an odd height.
        assert_eq!(glyph_center(Part::Close, (40.0, 28.0), 2.0), (40.0, 28.0));
        let odd = Look {
            decor: Decor::Unified,
            width: 600,
            title: String::new(),
            active: true,
            dark: false,
            radius: 10,
            scale: 1,
            hover: Some(Part::Close),
            row: 57,
            ink: None,
        };
        let canvas = paint(&odd, &mut Text::default());
        // The lit circle is as tall above row 28 as below it: rows 21 and 34 (its edge) hold the same red.
        let red = |y: i32| canvas.pixels[((y * canvas.width + 20) * 4 + 3) as usize];
        assert_eq!(red(21), red(34), "centred on the pixel line at 28");
        // The arrow's weight is in its head: half a point down and left, a whole pixel at 2×.
        assert_eq!(glyph_center(Part::Zoom, (60.0, 14.0), 1.0), (59.5, 14.5));
        assert_eq!(glyph_center(Part::Zoom, (120.0, 28.0), 2.0), (119.0, 29.0));
        for index in 0..3 {
            let cx = FIRST_LIGHT_X + LIGHT_STEP * index as f32;
            let (sw, _, _) = shape([Part::Close, Part::Minimize, Part::Zoom][index]);
            assert!(
                cx - sw * HOVER_SCALE / 2.0 > 0.0
                    && cx + sw * HOVER_SCALE / 2.0 < CONTROLS_WIDTH as f32
            );
        }
    }

    #[test]
    fn a_read_ink_is_what_the_shapes_sleep_in() {
        // Toasti's Dark glass on a Light desktop (D1546): milk, not the day's sub.
        let pale = super::super::ink::pick(
            false,
            super::super::ink::Backdrop {
                dark_end: 0.15,
                light_end: 0.15,
            },
        );
        let look = Look {
            decor: Decor::Unified,
            width: 600,
            title: String::new(),
            active: true,
            dark: false,
            radius: 10,
            scale: 1,
            hover: None,
            row: UNIFIED_HEIGHT,
            ink: Some(pale),
        };
        let canvas = paint(&look, &mut Text::default());
        let i = ((19 * canvas.width + 20) * 4) as usize;
        assert_eq!(canvas.pixels[i..i + 4], [0xf4, 0xf5, 0xf8, 0xff]);
    }
}
