//! One screen's elements, front to back: the cursor, the overlay and top
//! layers, the windows from the top down (each with its title bar, edge, and
//! shadow: windows.rs), then the bottom and background layers.

mod ghost;
mod held;
mod layers;
mod peek;
mod pointer;
mod special;

use smithay::{
    backend::renderer::{ImportAll, ImportMem, Renderer},
    desktop::{Window, layer_map_for_output},
    output::Output,
    utils::{Logical, Rectangle, Scale},
    wayland::shell::wlr_layer::Layer,
};

use self::{layers::layer_elements, pointer::cursor_elements};
use super::{
    DashiElement,
    rounded::GlesAccess,
    windows::{Spot, framed_window, hugged, overview_window},
};
use crate::state::Dashi;

/// What to draw: an area of the space at a scale, with the layers of one
/// output; for a window capture, that window alone.
pub(crate) struct View<'a> {
    pub area: Rectangle<i32, Logical>,
    pub scale: Scale<f64>,
    pub output: &'a Output,
    pub cursor: bool,
    pub only: Option<Window>,
    /// The scale title bars are drawn at, when not the view's (a mirror's
    /// picture keeps its source's, so they aren't drawn again each frame).
    pub decor_scale: Option<i32>,
    /// Layer surfaces left out, by namespace (a held screen without the shell's capture card).
    pub without: &'a [String],
    /// A window's picture with its shadow and edge, as it is on screen (a held window).
    pub shadow: bool,
    /// This window and what is under it: no window above it, nor the top and overlay layers.
    pub beneath: Option<Window>,
}

/// A whole screen, as it is shown.
pub(crate) fn output_elements<R>(
    state: &mut Dashi,
    renderer: &mut R,
    output: &Output,
    with_cursor: bool,
) -> Vec<DashiElement<R>>
where
    R: Renderer + ImportAll + ImportMem + GlesAccess,
    R::TextureId: Clone + Send + 'static,
{
    // A screen that mirrors another shows that one's picture (outputs/mirror.rs).
    if state.mirrors.of(output).is_some() {
        return super::mirror::mirror_elements(state, renderer, output, with_cursor);
    }
    let Some(area) = state.space.output_geometry(output) else {
        return Vec::new();
    };
    // Held (`freeze`): the still, under the pointer and the shell's selection.
    if let Some(elements) = held::held_elements(state, renderer, output, area, with_cursor) {
        return elements;
    }
    let scale = Scale::from(output.current_scale().fractional_scale());
    view_elements(
        state,
        renderer,
        &View {
            area,
            scale,
            output,
            cursor: with_cursor,
            only: None,
            decor_scale: None,
            without: &[],
            shadow: false,
            beneath: None,
        },
    )
}

/// What `view` shows: an area of the space at a scale, with one output's layers.
pub(crate) fn view_elements<R>(
    state: &mut Dashi,
    renderer: &mut R,
    view: &View<'_>,
) -> Vec<DashiElement<R>>
where
    R: Renderer + ImportAll + ImportMem + GlesAccess,
    R::TextureId: Clone + Send + 'static,
{
    let output = view.output;
    let Some(output_geo) = state.space.output_geometry(output) else {
        return Vec::new();
    };
    let scale = view.scale;
    let origin = view.area.loc;
    state.refresh_decorations(view.decor_scale.unwrap_or(scale.x.ceil() as i32));

    let mut elements = Vec::new();
    if view.cursor {
        cursor_elements(state, renderer, view.area, scale, &mut elements);
    }
    let layer_offset = output_geo.loc - origin;
    // Locked: the lock screen over the wallpaper, and nothing of the session.
    if state.lock.locked {
        special::locked_elements(state, renderer, output, layer_offset, scale, &mut elements);
        return elements;
    }
    let spot = Spot {
        origin,
        scale,
        area: view.area,
        depth: view.only.is_none() || view.shadow,
    };
    // A window dragged in Mission Control: over the shell's Desktops row and
    // its pictures, so the person sees what they carry onto one; drawn here
    // instead of in its place among the windows.
    let dragged = state
        .overview_dragged()
        .filter(|_| view.only.is_none())
        .and_then(|id| {
            Some((
                id,
                state.windows.get(id)?.window.clone(),
                state.overview_rect_drawn(id)?,
            ))
        });
    if let Some((_, window, rect)) = &dragged {
        overview_window(state, renderer, window, (*rect, None), &spot, &mut elements);
    }
    let layers = layer_map_for_output(output);
    if view.only.is_none() && view.beneath.is_none() {
        // The shell's live pictures, over its panels (super::thumbnails).
        elements.extend(super::thumbnails::thumbnail_elements(
            state, renderer, output, view.area, scale,
        ));
        let top = state.shows_top_layers(output);
        for layer in [Layer::Overlay, Layer::Top]
            .into_iter()
            .filter(|layer| top || *layer == Layer::Overlay)
        {
            layer_elements(
                &layers,
                (layer, view.without),
                renderer,
                layer_offset,
                scale,
                &mut elements,
                Some(&mut *state),
            );
        }
        special::tile_preview(state, renderer, origin, scale, &mut elements);
        special::flying_ghosts(state, renderer, &spot, &mut elements);
    }
    let held = dragged.as_ref().map(|(id, _, _)| *id);
    window_elements(
        state,
        renderer,
        view,
        &spot,
        held,
        output_geo.size.w,
        &mut elements,
    );
    // The Space sliding in from beside on this screen: its windows, from where they wait.
    let sliding = state.spaces.slides_on(&view.output.name());
    for slide in sliding.into_iter().filter(|_| view.only.is_none()) {
        if let Some(offset) = state.slide_offset(slide.to, output_geo.size.w) {
            special::arriving_windows(state, renderer, slide.to, offset, &spot, &mut elements);
        }
    }
    if view.only.is_some() {
        return elements;
    }
    // The menu bar's glass down into a maximized window's top corners (render/glass/hug.rs).
    if let Some((frame, radius)) = hugged(state, &spot) {
        super::glass::hug_corners(&mut elements, frame, radius);
    }
    for layer in [Layer::Bottom, Layer::Background] {
        layer_elements(
            &layers,
            (layer, view.without),
            renderer,
            layer_offset,
            scale,
            &mut elements,
            None,
        );
    }
    // Behind everything: the wallpaper, across this screen.
    if let Some(wallpaper) = state
        .wallpaper
        .element(renderer, layer_offset, output_geo.size, scale)
    {
        elements.push(DashiElement::Memory(wallpaper));
    }
    elements
}

/// The windows from the top down, each where it is, in flight, or in Mission
/// Control (`dragged` is the one drawn above the Desktops row instead).
fn window_elements<R>(
    state: &mut Dashi,
    renderer: &mut R,
    view: &View<'_>,
    spot: &Spot,
    dragged: Option<crate::wm::WindowId>,
    screen_width: i32,
    elements: &mut Vec<DashiElement<R>>,
) where
    R: Renderer + ImportAll + ImportMem + GlesAccess,
    R::TextureId: Clone + Send + 'static,
{
    // One window's picture, of a window on a Space that does not show: drawn where it waits.
    if let Some(only) = &view.only
        && state.space.element_location(only).is_none()
    {
        let waits = state
            .windows
            .by_window(only)
            .and_then(|e| crate::session::agent_away::away_content(state, e.id));
        if let Some((window, content)) = waits {
            framed_window(state, renderer, &window, content.loc, spot, elements);
        }
        return;
    }
    // A window peeked at from the taskbar's pictures: it alone, the others glass (AN-5); only while
    // the shell that asked is there, so a shell that died mid-peek leaves no window hidden.
    if view.only.is_none()
        && view.beneath.is_none()
        && state.overview.is_none()
        && state.ipc.has_subscribers()
        && let Some(peeked) = state.thumbnails.peek
        && peek::peek_elements(state, renderer, spot, peeked, elements)
    {
        return;
    }
    let shown: Vec<Window> = state.space.elements().rev().cloned().collect();
    let under = |b: &Window| shown.iter().position(|w| w == b);
    let from = view.beneath.as_ref().and_then(under).unwrap_or(0);
    // A window a move carries is drawn from where the pointer is drawn (input/smoothing/).
    let carried = state.carried_shift();
    for window in &shown[from..] {
        if view.only.as_ref().is_some_and(|only| only != window) {
            continue;
        }
        let Some(mut frame_at) = state.space.element_location(window) else {
            continue;
        };
        // A window held in a move grab stays under the pointer while the Spaces slide (one carried stays put).
        let held = state
            .windows
            .by_window(window)
            .is_some_and(|e| state.goes_along(e.id));
        if let Some(space) = state.windows.by_window(window).map(|e| e.space)
            && !held
            && state.spaces.slide_of(space).is_some()
        {
            // A screen's own row slides on that screen alone, at its pace (D1645).
            if !state.spaces.slides_here(space, &view.output.name()) {
                continue;
            }
            frame_at += state.slide_offset(space, screen_width).unwrap_or_default();
        }
        let id = state.windows.by_window(window).map(|e| e.id);
        if let Some((id, flight)) =
            id.and_then(|id| Some((id, state.motion.flights.get(&id).copied()?)))
        {
            let corner = flight.corner(f64::from(state.chrome_style.radius));
            overview_window(
                state,
                renderer,
                window,
                (state.flight_rect(id, &flight), corner),
                spot,
                elements,
            );
            continue;
        }
        if state.overview.is_some() {
            if let Some(id) = id
                && dragged != Some(id)
                && let Some(rect) = state.overview_rect(id)
            {
                overview_window(state, renderer, window, (rect, None), spot, elements);
            }
            continue;
        }
        if let Some((_, shift)) = carried.as_ref().filter(|(w, _)| w == window) {
            frame_at += *shift;
        }
        framed_window(state, renderer, window, frame_at, spot, elements);
    }
}
