//! The screen an xdg_popup (a menu, a tooltip, a browser's hover card) is
//! kept inside, and the screen it draws for.
//!
//! Kept inside: the screen its anchor is on, where it was asked for (a
//! right-click's pointer, a button's middle). It was the first screen, so a
//! window's menus on the second screen were slid over onto the first (D1806).
//!
//! Draws for: its parent's screen, the one its window draws for
//! (scale_screen.rs) or its panel's, from before its first configure and on
//! as that changes; never its own (D1805).

use smithay::{
    desktop::{
        PopupKind, Window, WindowSurfaceType, find_popup_root_surface, get_popup_toplevel_coords,
        layer_map_for_output,
    },
    output::Output,
    reexports::wayland_server::protocol::wl_surface::WlSurface,
    utils::{Logical, Point, Rectangle},
    wayland::{seat::WaylandFocus, shell::xdg::PopupSurface},
};

use crate::state::Dashi;

/// Where a popup's root (a window or a layer surface) has the (0, 0) its
/// popups are placed from, on screen, and the screen it draws for.
struct Root {
    origin: Point<i32, Logical>,
    screen: Option<Output>,
}

impl Dashi {
    /// Keep `popup` inside the screen its anchor is on.
    pub(crate) fn unconstrain_popup(&self, popup: &PopupSurface) {
        let kind = PopupKind::Xdg(popup.clone());
        let Some(root) = find_popup_root_surface(&kind)
            .ok()
            .and_then(|root| self.popup_root(&root))
        else {
            return;
        };
        // In the root's coordinates, as the positioner is.
        let from = root.origin + get_popup_toplevel_coords(&kind);
        let anchor = popup.with_pending_state(|state| state.positioner.anchor_rect);
        let middle = from + anchor.loc + Point::from((anchor.size.w / 2, anchor.size.h / 2));
        let screens: Vec<(Output, Rectangle<i32, Logical>)> = self
            .space
            .outputs()
            .filter_map(|output| Some((output.clone(), self.space.output_geometry(output)?)))
            .collect();
        let rects: Vec<_> = screens.iter().map(|(_, rect)| *rect).collect();
        let parent = root
            .screen
            .as_ref()
            .and_then(|screen| screens.iter().position(|(output, _)| output == screen));
        let Some(index) = anchor_screen(middle, &rects, parent) else {
            return;
        };
        let mut target = rects[index];
        target.loc -= from;
        popup.with_pending_state(|state| {
            state.geometry = state.positioner.get_unconstrained_geometry(target);
        });
    }

    /// The screen `popup` draws for: its parent window's or its panel's.
    pub(crate) fn popup_scale_output(&self, popup: &PopupKind) -> Option<Output> {
        let root = find_popup_root_surface(popup).ok()?;
        self.popup_root(&root)?.screen
    }

    /// Tell a new popup the scale to draw at, before its first configure,
    /// so it opens sharp at its size. False when its screen is not known yet.
    pub(crate) fn prefer_popup_scale(&self, popup: &PopupKind) -> bool {
        let Some(output) = self.popup_scale_output(popup) else {
            return false;
        };
        super::surface::draw_at(popup.wl_surface(), &output);
        true
    }

    fn popup_root(&self, root: &WlSurface) -> Option<Root> {
        let window: Option<&Window> = self
            .space
            .elements()
            .find(|window| window.wl_surface().as_deref() == Some(root));
        if let Some(window) = window {
            return Some(Root {
                origin: self.space.element_geometry(window)?.loc,
                screen: self.scale_output(window),
            });
        }
        self.space.outputs().find_map(|output| {
            let map = layer_map_for_output(output);
            let layer = map.layer_for_surface(root, WindowSurfaceType::TOPLEVEL)?;
            let at = map.layer_geometry(layer)?.loc;
            Some(Root {
                origin: self.space.output_geometry(output)?.loc + at,
                screen: Some(output.clone()),
            })
        })
    }
}

/// Of `screens`, the one a popup anchored at `anchor` (global) is kept
/// inside: the one the anchor is on, else its parent's, else the first.
fn anchor_screen(
    anchor: Point<i32, Logical>,
    screens: &[Rectangle<i32, Logical>],
    parent: Option<usize>,
) -> Option<usize> {
    screens
        .iter()
        .position(|screen| screen.contains(anchor))
        .or(parent.filter(|index| *index < screens.len()))
        .or((!screens.is_empty()).then_some(0))
}

#[cfg(test)]
mod tests {
    use super::anchor_screen;
    use smithay::utils::{Logical, Rectangle};

    fn rect(x: i32, y: i32, w: i32, h: i32) -> Rectangle<i32, Logical> {
        Rectangle::new((x, y).into(), (w, h).into())
    }

    /// The laptop's screen, and the 5K one to its right.
    fn screens() -> [Rectangle<i32, Logical>; 2] {
        [rect(0, 0, 1463, 914), rect(1463, 0, 2560, 1440)]
    }

    #[test]
    fn a_menu_stays_on_the_screen_it_was_asked_for() {
        assert_eq!(
            anchor_screen((2400, 600).into(), &screens(), Some(1)),
            Some(1)
        );
        assert_eq!(
            anchor_screen((300, 200).into(), &screens(), Some(0)),
            Some(0)
        );
    }

    #[test]
    fn a_window_across_the_edge_has_menus_on_both_screens() {
        // It draws for the 5K screen; a right-click on its laptop half stays there.
        assert_eq!(
            anchor_screen((1400, 300).into(), &screens(), Some(1)),
            Some(0)
        );
        assert_eq!(
            anchor_screen((1500, 300).into(), &screens(), Some(0)),
            Some(1)
        );
    }

    #[test]
    fn the_screen_on_the_left_is_not_the_first() {
        let [laptop, big] = screens();
        let swapped = [
            rect(2560, 0, 1463, 914),
            Rectangle::new((0, 0).into(), big.size),
        ];
        assert_eq!(laptop.size, swapped[0].size);
        assert_eq!(
            anchor_screen((1000, 700).into(), &swapped, Some(1)),
            Some(1)
        );
        assert_eq!(
            anchor_screen((2600, 100).into(), &swapped, Some(1)),
            Some(0)
        );
    }

    #[test]
    fn an_anchor_off_every_screen_uses_the_parents_then_the_first() {
        // Below the laptop's screen, beside the 5K one: nothing holds it.
        assert_eq!(
            anchor_screen((700, 1200).into(), &screens(), Some(1)),
            Some(1)
        );
        assert_eq!(anchor_screen((700, 1200).into(), &screens(), None), Some(0));
        assert_eq!(
            anchor_screen((700, 1200).into(), &screens(), Some(7)),
            Some(0)
        );
        assert_eq!(anchor_screen((0, 0).into(), &[], Some(0)), None);
    }
}
