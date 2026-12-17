//! A maximized window at rest, and its corners (decisions.md D1460 to D1462): its bottom
//! corners black while it reaches the screen's bottom edge, the bar's glass in its top ones
//! (render/glass/hug.rs). Only at rest: a window moved, flying, in the overview, full screen
//! or sliding in with its Space keeps its corners cut as any window's.

use smithay::{
    desktop::Window,
    utils::{Logical, Physical, Point, Rectangle},
};

use super::Spot;
use crate::state::Dashi;

/// `window`'s outer frame (its title bar included, global logical), its geometry's top-left
/// drawn at `at`, while it is maximized and at rest across all of the screen `spot` shows.
pub(super) fn at_rest(
    state: &Dashi,
    window: &Window,
    at: Point<i32, Logical>,
    spot: &Spot,
) -> Option<Rectangle<i32, Logical>> {
    let entry = state.windows.by_window(window)?;
    let still = entry.maximized
        && entry.fullscreen.is_none()
        && spot.depth
        && state.overview.is_none()
        && !state.goes_along(entry.id)
        && !state.motion.flights.contains_key(&entry.id)
        && state.chrome_style.radius > 0;
    if !still {
        return None;
    }
    let bar = state.bar_height(window);
    let size = window.geometry().size;
    let outer = Rectangle::new((at.x, at.y - bar).into(), (size.w, size.h + bar).into());
    across(outer, spot.area).then_some(outer)
}

/// Whether two edges are the same, in whole points: a screen 1920 px wide at 1.75 is 1097.14 points, which
/// its frame rounds up to 1098 and a filled window's down to 1097.
fn meet(a: i32, b: i32) -> bool {
    (a - b).abs() <= 1
}

/// Whether `outer` spans `screen` from side to side (not slid away with its Space).
fn across(outer: Rectangle<i32, Logical>, screen: Rectangle<i32, Logical>) -> bool {
    meet(outer.loc.x, screen.loc.x)
        && meet(outer.loc.x + outer.size.w, screen.loc.x + screen.size.w)
}

/// Whether a window at rest at `outer` reaches `screen`'s bottom edge: its bottom corners are
/// the screen's then, and black. Above a pinned Dock they are not (D1461).
pub(super) fn black_bottom(
    outer: Rectangle<i32, Logical>,
    screen: Rectangle<i32, Logical>,
) -> bool {
    across(outer, screen) && meet(outer.loc.y + outer.size.h, screen.loc.y + screen.size.h)
}

/// The frame, in the screen's pixels, and the corner radius there, of the window the menu bar's
/// glass bends into on the screen `spot` shows: the topmost maximized window, if it is at rest.
pub(crate) fn hugged(state: &Dashi, spot: &Spot) -> Option<(Rectangle<i32, Physical>, f64)> {
    let window = state.space.elements().rev().find(|window| {
        state
            .windows
            .by_window(window)
            // Sliding between Spaces, every window of the row moves: none is at rest.
            .is_some_and(|entry| {
                entry.maximized
                    && state.on_current_space(entry.id)
                    && state.spaces.slide_of(entry.space).is_none()
            })
            && state
                .space
                .element_location(window)
                .is_some_and(|at| spot.area.contains(at))
    })?;
    let at = state.space.element_location(window)?;
    let outer = at_rest(state, window, at, spot)?;
    let scale = spot.scale;
    let loc = (outer.loc - spot.origin).to_physical_precise_round(scale);
    // As wide as the window's surfaces are cut (rounding.rs), so the arcs meet.
    let size = outer.size.to_physical_precise_round(scale);
    Some((
        Rectangle::new(loc, size),
        f64::from(state.chrome_style.radius) * scale.x,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rect(x: i32, y: i32, w: i32, h: i32) -> Rectangle<i32, Logical> {
        Rectangle::new((x, y).into(), (w, h).into())
    }

    #[test]
    fn the_bottom_corners_are_black_only_down_to_the_screens_edge() {
        let screen = rect(0, 0, 1097, 686);
        // Filled under the bar, the Dock hidden: down to the bottom edge.
        assert!(black_bottom(rect(0, 28, 1097, 658), screen));
        // The Dock pinned: Fill stops above it, and the corners sit over the wallpaper.
        assert!(!black_bottom(rect(0, 28, 1097, 585), screen));
        // The second screen, to the right of the first.
        assert!(black_bottom(
            rect(1097, 28, 1097, 658),
            rect(1097, 0, 1097, 686)
        ));
        // The VM's screen: 1920 × 1200 px at 1.75 is 1098 × 686 points whole, the filled window 1097 wide.
        assert!(black_bottom(rect(0, 28, 1097, 658), rect(0, 0, 1098, 686)));
        // Sliding in with its Space, beside the screen.
        assert!(!black_bottom(rect(400, 28, 1097, 658), screen));
    }
}
