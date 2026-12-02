//! Peek (design.html AN-5, the taskbar's hover pictures): while the shell says so (`peek`), one
//! window is drawn alone, in front, where it is, and every other window on the screen as a pane
//! of thin glass in its place, so the person sees that window and where it lies among the rest
//! (Windows 7's Aero Peek, in Dashi's glass). Which window, and the panes' look, are the shell's;
//! this only draws. Where glass can't be drawn the others are simply left out.

use smithay::{
    backend::renderer::{ImportAll, ImportMem, Renderer},
    desktop::Window,
    utils::{Point, Rectangle, Size},
};

use crate::{
    render::{
        DashiElement,
        rounded::GlesAccess,
        thumbnails::Peeked,
        windows::{Spot, framed_window},
    },
    state::Dashi,
};

/// The windows as `peek` shows them: false (nothing drawn) when the window peeked at is not on
/// this view's screens, so they are drawn as they are.
pub(super) fn peek_elements<R>(
    state: &mut Dashi,
    renderer: &mut R,
    spot: &Spot,
    peek: Peeked,
    elements: &mut Vec<DashiElement<R>>,
) -> bool
where
    R: Renderer + ImportAll + ImportMem + GlesAccess,
    R::TextureId: Clone + Send + 'static,
{
    let Some(window) = state.windows.get(peek.window).map(|e| e.window.clone()) else {
        return false;
    };
    let Some(at) = state.space.element_location(&window) else {
        return false;
    };
    // The one peeked at, in front of all, as it is.
    framed_window(state, renderer, &window, at, spot, elements);
    let Some(outline) = peek.outline else {
        return true;
    };
    let others: Vec<Window> = state
        .space
        .elements()
        .rev()
        .filter(|other| **other != window)
        .cloned()
        .collect();
    for (index, other) in others.iter().enumerate() {
        let Some(at) = state.space.element_location(other) else {
            continue;
        };
        // The whole frame, its title bar included, in the view's pixels.
        let bar = state.bar_height(other);
        let size = other.geometry().size;
        let frame = Rectangle::new(
            (Point::from((at.x, at.y - bar)) - spot.origin).to_physical_precise_round(spot.scale),
            Size::from((size.w, size.h + bar)).to_physical_precise_round(spot.scale),
        );
        let look = (outline.level, outline.radius.get());
        if let Some(pane) = state.glass.outline_element(index, frame, look, spot.scale) {
            elements.push(DashiElement::Glass(pane));
        }
    }
    true
}
