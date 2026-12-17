//! A maximized window's top corners under the menu bar (decisions.md D1460 to D1462): the bar's
//! glass carries down into them and its hairline bends round the window's arc, so the bar and
//! the window read as one piece.
//!
//! Each corner is a pane of the bar's own, R × R, put just behind the bar's pane among the
//! screen's elements: in front of the window, beside the bar's pane and touching it, so it is
//! frosted in the bar's run (group.rs), from the same picture and the same blur. It draws the
//! glass only outside the window's arc (where the window's cut corner shows through) and the
//! bar's hairline along the arc, on the window's edge pixels as the bar's straight hairline is
//! on its first row. The bar's own hairline stops where the corners take over.

use smithay::utils::{Physical, Point, Rectangle};

use super::{
    element::{GlassElement, Owner, PaneKey},
    surfaces::MOST_PANES,
};
use crate::render::{DashiElement, GlesAccess};

/// How a pane bends from its own shape: a window's corner it hugs, and where its bottom
/// hairline runs. The default: its own shape, its hairline all round.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub(crate) struct Bend {
    /// The arc of the window's corner it hugs: its centre and radius, in the screen's pixels.
    pub hug: Option<(Point<f64, Physical>, f64)>,
    /// Where its bottom hairline runs (from x to x, the screen's pixels); none: all along.
    pub keel_span: Option<(i32, i32)>,
}

/// The corners' places in the bar's list: past every pane a surface may name.
const FIRST_CORNER: usize = MOST_PANES;

/// Bend the pane of glass that `window`'s top edge meets (the menu bar's) down into the
/// window's two top corners, cut `radius` round (the screen's pixels), and stop its hairline
/// there. `window` is the window's frame on the screen, its title bar included. False, and
/// nothing changed, when no whole pane of a surface's meets it across its width.
pub(crate) fn hug_corners<R>(
    elements: &mut Vec<DashiElement<R>>,
    window: Rectangle<i32, Physical>,
    radius: f64,
) -> bool
where
    R: smithay::backend::renderer::ImportAll + smithay::backend::renderer::ImportMem + GlesAccess,
    R::TextureId: Clone + Send + 'static,
{
    let side = radius.ceil() as i32;
    if side <= 0 || window.size.w < 2 * side {
        return false;
    }
    let Some(at) = elements.iter().position(|element| match element {
        DashiElement::Glass(pane) => meets(pane, window),
        _ => false,
    }) else {
        return false;
    };
    let DashiElement::Glass(bar) = &mut elements[at] else {
        return false;
    };
    let (left, right) = (window.loc.x, window.loc.x + window.size.w);
    bar.bend.keel_span = Some((left + side, right - side));
    let (owner, look, twin) = (bar.key.owner.clone(), bar.look, bar.twin);
    let top = f64::from(window.loc.y);
    let corners = [
        (left, f64::from(left) + radius),
        (right - side, f64::from(right) - radius),
    ];
    for (n, (x, centre)) in corners.into_iter().enumerate() {
        let key = PaneKey {
            owner: owner.clone(),
            index: FIRST_CORNER + n,
        };
        let square = Rectangle::new((x, window.loc.y).into(), (side, side).into());
        let mut pane = GlassElement::new(key, square, look, 1.0).clipped(None, twin);
        pane.bend.hug = Some(((centre, top + radius).into(), radius));
        elements.insert(at + 1 + n, DashiElement::Glass(pane));
    }
    true
}

/// Whether `pane` is a whole pane of a surface's whose bottom edge is `window`'s top, across
/// all its width.
fn meets(pane: &GlassElement, window: Rectangle<i32, Physical>) -> bool {
    let g = pane.geometry;
    matches!(pane.key.owner, Owner::Surface(_))
        && pane.alpha >= 1.0
        && pane.cut.is_none()
        && pane.bend.hug.is_none()
        && g.loc.y + g.size.h == window.loc.y
        && g.loc.x <= window.loc.x
        && g.loc.x + g.size.w >= window.loc.x + window.size.w
}

#[cfg(test)]
#[path = "hug_tests.rs"]
mod tests;
