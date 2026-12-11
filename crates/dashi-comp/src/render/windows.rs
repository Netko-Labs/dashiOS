//! One window's elements, front to back: its popups, the edge (depth/), its
//! title bar or lights and its surfaces (the main one with rounded corners),
//! then its shadow and ring. Drawn in its frame, small (the overview, a
//! flight to the Dock), or sliding in with its Space.

use smithay::{
    backend::renderer::{
        ImportAll, ImportMem, Renderer,
        element::{
            AsRenderElements, Kind,
            surface::{WaylandSurfaceRenderElement, render_elements_from_surface_tree},
            utils::RescaleRenderElement,
        },
    },
    desktop::{PopupManager, Window},
    reexports::wayland_server::protocol::wl_surface::WlSurface,
    utils::{Logical, Physical, Point, Rectangle, Scale, Size},
};

mod glass;
mod maximized;
mod memory;
mod rounding;

use glass::push_glass;

pub(crate) use maximized::hugged;
pub(crate) use memory::push_memory;
use rounding::rounding;

use super::{
    DashiElement,
    depth::{self, Placement},
    rounded::GlesAccess,
    titlebar::Decor,
};
use crate::state::Dashi;

/// Where and how a window is drawn on a view.
pub(crate) struct Spot {
    /// The view's top-left, global logical, and its scale.
    pub origin: Point<i32, Logical>,
    pub scale: Scale<f64>,
    /// The view's area, global logical (where a shadow may show).
    pub area: Rectangle<i32, Logical>,
    /// With its shadow and edge (not in a capture of the window alone).
    pub depth: bool,
}

/// A popup's surface, where it is drawn, and its elements.
type Popup<R> = (
    WlSurface,
    Point<i32, Physical>,
    Vec<WaylandSurfaceRenderElement<R>>,
);

/// A window's surfaces as two lists, front to back: its popups, then its own tree.
fn surface_layers<R>(
    renderer: &mut R,
    window: &Window,
    at: Point<i32, Physical>,
    scale: Scale<f64>,
) -> (Vec<Popup<R>>, Vec<WaylandSurfaceRenderElement<R>>)
where
    R: Renderer + ImportAll,
    R::TextureId: Clone + 'static,
{
    let Some(toplevel) = window.toplevel() else {
        return (Vec::new(), window.render_elements(renderer, at, scale, 1.0));
    };
    let surface = toplevel.wl_surface();
    let mut popups = Vec::new();
    for (popup, offset) in PopupManager::popups_for_surface(surface) {
        let offset = (window.geometry().loc + offset - popup.geometry().loc)
            .to_physical_precise_round(scale);
        let drawn = render_elements_from_surface_tree::<_, WaylandSurfaceRenderElement<R>>(
            renderer,
            popup.wl_surface(),
            at + offset,
            scale,
            1.0,
            Kind::Unspecified,
        );
        popups.push((popup.wl_surface().clone(), at + offset, drawn));
    }
    let tree = render_elements_from_surface_tree::<_, WaylandSurfaceRenderElement<R>>(
        renderer,
        surface,
        at,
        scale,
        1.0,
        Kind::Unspecified,
    );
    (popups, tree)
}

fn depth_of<R>(
    state: &mut Dashi,
    renderer: &mut R,
    window: &Window,
    placed: Placement,
    spot: &Spot,
) -> depth::Sides
where
    R: Renderer + GlesAccess,
{
    match state.windows.by_window(window).map(|entry| entry.id) {
        Some(id) if spot.depth => {
            depth::window_depth(state, renderer.gles(), id, &placed, spot.area, spot.scale)
        }
        _ => depth::Sides::default(),
    }
}

/// A window in its frame: `at` is where its geometry's top-left is (global logical).
pub(crate) fn framed_window<R>(
    state: &mut Dashi,
    renderer: &mut R,
    window: &Window,
    at: Point<i32, Logical>,
    spot: &Spot,
    elements: &mut Vec<DashiElement<R>>,
) where
    R: Renderer + ImportAll + ImportMem + GlesAccess,
    R::TextureId: Clone + Send + 'static,
{
    let scale = spot.scale;
    let bar = state.bar_height(window);
    let size = window.geometry().size;
    let outer = Rectangle::new(
        Point::from((at.x, at.y - bar)),
        Size::from((size.w, size.h + bar)),
    );
    let placed = Placement {
        frame: outer.to_f64(),
        small: 1.0,
        ring: true,
    };
    let sides = depth_of(state, renderer, window, placed, spot);
    let entry = state.windows.by_window(window);
    let decor = entry.map(|entry| entry.decor).unwrap_or(Decor::None);
    let image = entry.and_then(|entry| entry.title_images.get(state.decor_scale));
    let on_view = |at: Point<i32, Logical>| -> Point<i32, Physical> {
        (at - spot.origin).to_physical_precise_round(scale)
    };
    let surface_at = on_view(at - window.geometry().loc);
    let (popups, tree) = surface_layers(renderer, window, surface_at, scale);
    // Each popup, its glass behind it (render/glass/).
    for (surface, popup_at, drawn) in popups {
        elements.extend(drawn.into_iter().map(DashiElement::Surface));
        push_glass(state, &surface, popup_at, scale, (None, None), elements);
    }
    elements.extend(sides.front.map(DashiElement::Depth));
    // A unified window's lights, unless its app hid them (fading as they go and come back).
    let lights = state.lights_alpha(window);
    let lights_at = at + state.lights_origin_of(window);
    if let (Decor::Unified, Some(image), Some(alpha)) = (decor, image, lights) {
        push_memory(
            renderer,
            on_view(lights_at).to_f64(),
            &image.buffer,
            None,
            (alpha < 1.0).then_some(alpha),
            elements,
        );
    }
    // Dashi's frame rounds the corners: the bottom ones under its bar, all four on a unified window
    // (and on a maximized one that draws its own), on every surface that reaches them. Maximized
    // at rest down to the screen's bottom edge, its bottom corners are black instead (D1460).
    let black = maximized::at_rest(state, window, at, spot)
        .is_some_and(|outer| maximized::black_bottom(outer, spot.area));
    let rounding = rounding(state, renderer, window, on_view(at), scale, (1.0, None))
        .map(|rounding| rounding.black_bottom(black));
    elements.extend(tree.into_iter().map(|element| match &rounding {
        Some(rounding) if rounding.reaches(&element) => {
            DashiElement::Rounded(rounding.element(element))
        }
        _ => DashiElement::Surface(element),
    }));
    // Its glass, behind its surfaces and cut to its frame.
    if let Some(toplevel) = window.toplevel() {
        let frame = Rectangle::new(on_view(at), size.to_physical_precise_round(scale));
        let clip = rounding.as_ref().map_or(
            crate::render::glass::Clip {
                rect: frame,
                radii: (0.0, 0.0),
            },
            |rounding| rounding.glass_clip(),
        );
        push_glass(
            state,
            toplevel.wl_surface(),
            surface_at,
            scale,
            (Some(clip), None),
            elements,
        );
    }
    if let (Decor::Standard, Some(image)) = (decor, image) {
        push_memory(
            renderer,
            on_view(outer.loc).to_f64(),
            &image.buffer,
            None,
            None,
            elements,
        );
    }
    elements.extend(sides.back.map(DashiElement::Depth));
}

/// A window drawn small where the overview puts it (`rect`: its outer frame there), its
/// corners its own scaled with it, or `corner` (points, at that size: a rising window's).
pub(crate) fn overview_window<R>(
    state: &mut Dashi,
    renderer: &mut R,
    window: &Window,
    (rect, corner): (Rectangle<f64, Logical>, Option<f64>),
    spot: &Spot,
    elements: &mut Vec<DashiElement<R>>,
) where
    R: Renderer + ImportAll + ImportMem + GlesAccess,
    R::TextureId: Clone + Send + 'static,
{
    let (origin, scale) = (spot.origin.to_f64(), spot.scale);
    let geometry = window.geometry();
    let bar = f64::from(state.bar_height(window));
    let outer_w = f64::from(geometry.size.w.max(1));
    let s = rect.size.w / outer_w;
    let placed = Placement {
        frame: rect,
        small: s,
        ring: false,
    };
    let sides = depth_of(state, renderer, window, placed, spot);
    elements.extend(sides.front.map(DashiElement::Depth));
    let inner = rect.loc + Point::from((0.0, bar * s));
    // Drawn at full size at its small spot, then shrunk about that spot (popups and subsurfaces too).
    let surface_at = (inner - geometry.loc.to_f64() - origin)
        .to_physical(scale)
        .to_i32_round();
    let about = (inner - origin).to_physical(scale).to_i32_round();
    // Rounded as in its frame, at its small size (the corners its edge and shadow follow).
    let unified = state
        .windows
        .by_window(window)
        .is_some_and(|entry| entry.decor == Decor::Unified);
    // Its lights as they show now (none while its app hides them).
    let lights = state.lights_alpha(window);
    let alpha = lights.filter(|alpha| *alpha < 1.0);
    let rounding = rounding(state, renderer, window, about, scale, (s, corner));
    // Its title bar or lights, the whole image shrunk with it at the same spot.
    let title = state
        .windows
        .by_window(window)
        .and_then(|entry| entry.title_images.get(state.decor_scale))
        .filter(|image| image.shows(bar))
        .filter(|_| !unified || lights.is_some())
        .map(|image| {
            let own = image.size().to_f64();
            let size = Size::from((
                (own.w * s).round().max(1.0) as i32,
                (own.h * s).round().max(1.0) as i32,
            ));
            (image.buffer.clone(), own, size)
        });
    let at = (rect.loc - origin).to_physical(scale);
    if let Some((buffer, own, size)) = title.as_ref().filter(|_| unified) {
        // Where its app placed them (set_controls_origin), shrunk with it.
        let placed = state.lights_origin_of(window).to_f64().upscale(s);
        let at = (rect.loc + placed - origin).to_physical(scale);
        push_memory(renderer, at, buffer, Some((*own, *size)), alpha, elements);
    }
    elements.extend(
        window
            .render_elements::<WaylandSurfaceRenderElement<R>>(renderer, surface_at, scale, 1.0)
            .into_iter()
            .map(|element| match &rounding {
                Some(rounding) if rounding.reaches(&element) => DashiElement::ScaledRounded(
                    RescaleRenderElement::from_element(rounding.element(element), about, s),
                ),
                _ => DashiElement::Scaled(RescaleRenderElement::from_element(element, about, s)),
            }),
    );
    // Its glass, shrunk with it about the same spot and cut to its frame there, as at full size (D1452).
    let radii = rounding
        .as_ref()
        .map(|rounding| rounding.glass_clip().radii);
    glass::push_small(
        state,
        window,
        (surface_at, about, s),
        (scale, radii),
        elements,
    );
    if let Some((buffer, own, size)) = title.as_ref().filter(|_| !unified) {
        push_memory(renderer, at, buffer, Some((*own, *size)), None, elements);
    }
    elements.extend(sides.back.map(DashiElement::Depth));
}
