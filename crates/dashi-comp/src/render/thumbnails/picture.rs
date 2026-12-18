//! One window's own live picture at a place of the compositor's choosing, cut to a rect: the snap ghost
//! (M1, render/scene/ghost.rs), drawn as the pictures are (draw.rs), under ids of its own.

use smithay::{
    backend::renderer::{ImportAll, ImportMem, Renderer},
    desktop::Window,
    utils::{Logical, Point, Rectangle, Scale},
};

use super::draw::{Small, WINDOW_SLOTS, small_window, title_of};
use crate::{
    render::{DashiElement, GlesAccess},
    state::Dashi,
};

/// The snap ghost's picture, numbered past every window picture's.
const GHOST_SLOT: usize = WINDOW_SLOTS * 2;

/// Where a picture goes: the window's outer frame there (its bar included), and the rect it is cut to.
pub(crate) struct Placed {
    pub outer: Rectangle<f64, Logical>,
    pub crop: Rectangle<i32, Logical>,
}

/// `window`'s own live picture, placed (`at`) on a view from `origin` at `scale`.
pub(crate) fn window_picture<R>(
    state: &mut Dashi,
    renderer: &mut R,
    window: &Window,
    at: Placed,
    (origin, scale): (Point<i32, Logical>, Scale<f64>),
    elements: &mut Vec<DashiElement<R>>,
) where
    R: Renderer + ImportAll + ImportMem + GlesAccess,
    R::TextureId: Clone + Send + 'static,
{
    let bar = state.bar_height(window);
    let job = Small {
        slot: GHOST_SLOT,
        window: window.clone(),
        outer: at.outer,
        bar: f64::from(bar),
        title: title_of(state, window, bar),
        crop: at.crop,
    };
    small_window(state, renderer, &job, origin, scale, elements);
}
