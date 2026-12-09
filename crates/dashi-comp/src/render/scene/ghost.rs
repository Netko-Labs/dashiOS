//! The snap ghost (M1, decisions.md D1194; the delight roast's mock-snap, the power-user's mock-tiling): where a
//! dragged window would tile, the window's own live picture in its slot under the accent's veil, ringed in the
//! accent, grown out of the window's frame in 120 ms (at once under Reduce Motion), on the slot's pane of glass;
//! at its foot a chip with a small map of the screen's zones (the one it lands in filled), the zone's name and its
//! keys. The colours, the words and the keys are the shell's (`layout`); this only draws them.

use std::time::Duration;

use smithay::{
    backend::renderer::{
        ImportAll, ImportMem, Renderer,
        element::{
            Kind,
            memory::MemoryRenderBuffer,
            solid::{SolidColorBuffer, SolidColorRenderElement},
        },
    },
    utils::{Logical, Physical, Point, Rectangle, Scale, Size},
};

use crate::{
    render::{
        DashiElement, GlesAccess,
        depth::{DepthElement, Shape, Side, program, style::Line},
        thumbnails::{Placed, window_picture},
        windows::push_memory,
    },
    state::Dashi,
    wm::{GhostCache, GhostLook},
};

mod chip;

/// The ghost grows out of the window's frame this long.
const GROW: Duration = Duration::from_millis(120);
/// The rim, and the gutter of glass between it and the picture (logical).
const RIM: f64 = 2.5;
const GUTTER: f64 = 4.0;
/// The picture is never drawn bigger than this of its own size: past it, it would blur.
const MOST_GROWN: f64 = 1.25;
/// The chip's foot is this far above the slot's.
const CHIP_LIFT: f64 = 16.0;

fn mix(a: Rectangle<f64, Logical>, b: Rectangle<f64, Logical>, t: f64) -> Rectangle<f64, Logical> {
    let at = |x: f64, y: f64| x + (y - x) * t;
    Rectangle::new(
        (at(a.loc.x, b.loc.x), at(a.loc.y, b.loc.y)).into(),
        (at(a.size.w, b.size.w), at(a.size.h, b.size.h)).into(),
    )
}

fn inset(rect: Rectangle<f64, Logical>, by: f64) -> Rectangle<f64, Logical> {
    Rectangle::new(
        (rect.loc.x + by, rect.loc.y + by).into(),
        (
            (rect.size.w - 2.0 * by).max(1.0),
            (rect.size.h - 2.0 * by).max(1.0),
        )
            .into(),
    )
}

fn on_view(
    rect: Rectangle<f64, Logical>,
    origin: Point<i32, Logical>,
    scale: Scale<f64>,
) -> Rectangle<i32, Physical> {
    Rectangle::new(
        (rect.loc - origin.to_f64())
            .to_physical(scale)
            .to_i32_round(),
        rect.size.to_physical(scale).to_i32_round(),
    )
}

/// How far the ghost has grown (eased, 0 to 1), and whether it is still growing.
pub(super) fn grown(elapsed: Duration, reduce: bool) -> (f64, bool) {
    if reduce {
        return (1.0, false);
    }
    let t = (elapsed.as_secs_f64() / GROW.as_secs_f64()).min(1.0);
    (1.0 - (1.0 - t).powi(3), t < 1.0)
}

/// Where the window's picture goes in `content`: its outer frame `size` scaled to cover it from its top left (its
/// controls always in sight), never past `MOST_GROWN`, and cut to it.
pub(super) fn cover(size: Size<f64, Logical>, content: Rectangle<f64, Logical>) -> Placed {
    let by = (content.size.w / size.w.max(1.0))
        .max(content.size.h / size.h.max(1.0))
        .min(MOST_GROWN);
    Placed {
        outer: Rectangle::new(content.loc, (size.w * by, size.h * by).into()),
        crop: content.to_i32_round(),
    }
}

fn premultiplied([r, g, b, a]: [f32; 4]) -> [f32; 4] {
    [r * a, g * a, b * a, a]
}

/// The ghost, front to back, when the preview shows one; false when it doesn't (the plain pane is drawn then).
pub(super) fn ghost_elements<R>(
    state: &mut Dashi,
    renderer: &mut R,
    (origin, scale): (Point<i32, Logical>, Scale<f64>),
    elements: &mut Vec<DashiElement<R>>,
) -> bool
where
    R: Renderer + ImportAll + ImportMem + GlesAccess,
    R::TextureId: Clone + Send + 'static,
{
    let (Some(frame), Some(look), Some(shown)) =
        (state.zones.preview, state.zones.look, state.zones.shown)
    else {
        return false;
    };
    let (Some(ghost), Some(window)) = (
        look.ghost,
        state
            .zones
            .window
            .and_then(|id| state.windows.get(id))
            .map(|e| e.window.clone()),
    ) else {
        return false;
    };
    let (t, growing) = grown(shown.at.elapsed(), state.chrome_style.reduce_motion);
    if growing {
        state.wakes.poke();
    }
    let slot = mix(shown.from.to_f64(), inset(frame.to_f64(), look.inset), t);
    let content = inset(slot, GUTTER);
    let slot_px = on_view(slot, origin, scale);
    if let Some((buffer, at)) = chip::chip(state, shown.zone, &ghost, slot, scale) {
        push_memory(
            renderer,
            (at - origin.to_f64()).to_physical(scale),
            &buffer,
            None,
            None,
            elements,
        );
    }
    if let Some(rim) = rim(
        &mut state.zones.cache,
        renderer,
        slot_px,
        look.radius * scale.x,
        &ghost,
        scale,
    ) {
        elements.push(DashiElement::Depth(rim));
    }
    let veil = SolidColorBuffer::new(
        content.size.to_physical(scale).to_i32_round().to_logical(1),
        premultiplied(ghost.veil),
    );
    elements.push(DashiElement::Solid(SolidColorRenderElement::from_buffer(
        &veil,
        on_view(content, origin, scale).loc,
        1.0,
        1.0,
        Kind::Unspecified,
    )));
    let bar = f64::from(state.bar_height(&window));
    let size = window.geometry().size.to_f64() + Size::from((0.0, bar));
    window_picture(
        state,
        renderer,
        &window,
        cover(size, content),
        (origin, scale),
        elements,
    );
    if let Some(pane) = state
        .glass
        .preview_element(slot_px, look.level, look.radius, scale)
    {
        elements.push(DashiElement::Glass(pane));
    }
    true
}

/// The rim: a band `RIM` wide inside the slot's rounded edge, in the rim's colour (the windows' ring shader).
fn rim<R>(
    cache: &mut GhostCache,
    renderer: &mut R,
    slot: Rectangle<i32, Physical>,
    radius: f64,
    ghost: &GhostLook,
    scale: Scale<f64>,
) -> Option<DepthElement>
where
    R: Renderer + GlesAccess,
{
    let program = program(renderer.gles())?;
    let drawn = (slot, ghost.rim);
    if cache.last != Some(drawn) {
        cache.last = Some(drawn);
        cache.commit.increment();
    }
    let shape = Shape {
        side: Side::Front,
        area: slot,
        frame: Rectangle::from_size(slot.size.to_f64()),
        radius,
        shadow: Default::default(),
        line: Line {
            color: ghost.rim,
            width: RIM * scale.x,
        },
    };
    Some(DepthElement::new(
        cache.id.clone(),
        cache.commit,
        program,
        &shape,
    ))
}

/// A memory image the chip module drew, and where its top left goes (global logical).
pub(super) type Chip = (MemoryRenderBuffer, Point<f64, Logical>);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_ghost_grows_in_120_ms_eased_and_at_once_under_reduce_motion() {
        assert_eq!(grown(Duration::ZERO, false), (0.0, true));
        let (half, growing) = grown(Duration::from_millis(60), false);
        assert!(
            growing && half > 0.5,
            "ease out: past half by half time ({half})"
        );
        assert_eq!(grown(Duration::from_millis(120), false), (1.0, false));
        assert_eq!(grown(Duration::ZERO, true), (1.0, false));
    }

    #[test]
    fn the_picture_covers_its_slot_from_the_top_left_and_never_blurs() {
        let content = Rectangle::new((10.0, 40.0).into(), (800.0, 840.0).into());
        // A landscape window into a tall half: as tall as the slot, cut at the right.
        let placed = cover((1000.0, 700.0).into(), content);
        assert_eq!(placed.outer.loc, content.loc);
        assert!((placed.outer.size.h - 840.0).abs() < 1e-9);
        assert!(placed.outer.size.w > content.size.w);
        assert_eq!(placed.crop, content.to_i32_round());
        // A small window: grown at most a quarter, so its picture stays sharp.
        let small = cover((300.0, 200.0).into(), content);
        assert!((small.outer.size.w - 375.0).abs() < 1e-9);
    }
}
