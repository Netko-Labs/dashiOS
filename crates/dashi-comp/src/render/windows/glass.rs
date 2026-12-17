//! A window's glass (render/glass/): behind its surfaces, cut to its frame, in its frame or
//! small with it.

use smithay::{
    backend::renderer::{ImportAll, ImportMem, Renderer, utils::with_renderer_surface_state},
    desktop::Window,
    reexports::wayland_server::protocol::wl_surface::WlSurface,
    utils::{Physical, Point, Rectangle, Scale},
};

use crate::{
    render::{
        DashiElement,
        glass::{Clip, Motion},
        rounded::GlesAccess,
    },
    state::Dashi,
};

/// The glass of `surface`, drawn at `at`, behind what is already in `elements`: cut to `clip`,
/// and shrunk with the window in `motion`.
pub(super) fn push_glass<R>(
    state: &Dashi,
    surface: &WlSurface,
    at: Point<i32, Physical>,
    scale: Scale<f64>,
    (clip, motion): (Option<Clip>, Motion),
    elements: &mut Vec<DashiElement<R>>,
) where
    R: Renderer + ImportAll + ImportMem + GlesAccess,
    R::TextureId: Clone + Send + 'static,
{
    let Some(size) = with_renderer_surface_state(surface, |s| s.surface_size()).flatten() else {
        return;
    };
    let panes = state
        .glass
        .surface_elements(surface, (at, size), scale, (motion, clip), None);
    elements.extend(panes.into_iter().map(DashiElement::Glass));
}

/// A window's glass where it is drawn small (the overview, a flight to the Dock): its surface
/// made at `at` and shrunk `by` about `about` (its geometry's top-left), as its surfaces are, and
/// cut to its frame there, its corners `radii` round (none: square) (D1452).
pub(super) fn push_small<R>(
    state: &Dashi,
    window: &Window,
    (at, about, by): (Point<i32, Physical>, Point<i32, Physical>, f64),
    (scale, radii): (Scale<f64>, Option<(f32, f32)>),
    elements: &mut Vec<DashiElement<R>>,
) where
    R: Renderer + ImportAll + ImportMem + GlesAccess,
    R::TextureId: Clone + Send + 'static,
{
    let Some(toplevel) = window.toplevel() else {
        return;
    };
    let size = window
        .geometry()
        .size
        .to_f64()
        .to_physical(scale)
        .upscale(by)
        .to_i32_round();
    let clip = Clip {
        rect: Rectangle::new(about, size),
        radii: radii.unwrap_or((0.0, 0.0)),
    };
    push_glass(
        state,
        toplevel.wl_surface(),
        at,
        scale,
        (Some(clip), Some((1.0, about, by))),
        elements,
    );
}
