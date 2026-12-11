//! Where a unified window's traffic lights are: at its top-left until its
//! app places them (dashi-chrome-v1 version 6, `set_controls_origin`: a
//! sidebar on the right, or floating in, with the lights in its first row),
//! kept inside the window. They are drawn (`render/windows.rs`,
//! `render/thumbnails/`) and pressed (`input/decorations.rs`) there.

use smithay::{
    desktop::Window,
    reexports::wayland_server::protocol::wl_surface::WlSurface,
    utils::{Logical, Point, Size},
};

use crate::{render::titlebar::CONTROLS_WIDTH, state::Dashi};

/// Where the controls' area goes in a window `size` big, in a toolbar strip
/// `row` high, when its app asked for `origin` (`set_controls_origin`): there,
/// kept inside the window (an origin past an edge is drawn at that edge).
/// A window with no size yet keeps it as asked.
pub(crate) fn fit_controls(
    origin: Point<i32, Logical>,
    size: Size<i32, Logical>,
    row: i32,
) -> Point<i32, Logical> {
    if size.w <= 0 || size.h <= 0 {
        return origin;
    }
    let x = origin.x.min(size.w - CONTROLS_WIDTH).max(0);
    let y = origin.y.min(size.h - row).max(0);
    Point::from((x, y))
}

impl Dashi {
    /// dashi-chrome-v1 `set_controls_origin`: a unified window's lights'
    /// area goes to `origin` (surface-local), at once; they are drawn and
    /// pressed there, and its app hears where they are now.
    pub(crate) fn set_controls_origin(&mut self, surface: &WlSurface, origin: Point<i32, Logical>) {
        let Some(entry) = self.windows.by_surface_mut(surface) else {
            return;
        };
        let origin = Point::from((origin.x.max(0), origin.y.max(0)));
        if entry.controls_origin == origin {
            return;
        }
        entry.controls_origin = origin;
        entry.hover = None;
        self.send_controls(surface);
        self.lights_backdrop_changed(surface);
        self.wakes.poke();
    }

    /// Where `window`'s lights' area is now, from its top-left: (0, 0) for a
    /// window it doesn't know or that isn't unified.
    pub(crate) fn lights_origin_of(&self, window: &Window) -> Point<i32, Logical> {
        self.windows
            .by_window(window)
            .map_or(Point::from((0, 0)), |entry| {
                entry.lights_origin(self.chrome_style.row)
            })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::render::titlebar::UNIFIED_HEIGHT;

    #[test]
    fn placed_lights_stay_inside_the_window() {
        let size = Size::from((800, 600));
        let at = |x, y| fit_controls(Point::from((x, y)), size, UNIFIED_HEIGHT);
        assert_eq!(at(0, 0), Point::from((0, 0)));
        assert_eq!(at(556, 8), Point::from((556, 8)), "a sidebar on the right");
        assert_eq!(at(-4, -9), Point::from((0, 0)));
        assert_eq!(
            at(790, 590),
            Point::from((800 - CONTROLS_WIDTH, 600 - UNIFIED_HEIGHT))
        );
        // A window narrower than the lights keeps them at its left.
        let small = fit_controls(Point::from((30, 0)), Size::from((40, 20)), UNIFIED_HEIGHT);
        assert_eq!(small, Point::from((0, 0)));
        let unsized_window =
            fit_controls(Point::from((556, 8)), Size::from((0, 0)), UNIFIED_HEIGHT);
        assert_eq!(
            unsized_window,
            Point::from((556, 8)),
            "kept until the window has a size"
        );
    }
}
