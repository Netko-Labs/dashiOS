//! xdg-shell's side of a commit: a new toplevel's or popup's first configure,
//! and a popup kept inside the screen.

use smithay::{
    desktop::{PopupKind, PopupManager, find_popup_root_surface, get_popup_toplevel_coords},
    reexports::wayland_server::protocol::wl_surface::WlSurface,
    wayland::{
        compositor::with_states,
        shell::xdg::{PopupSurface, XdgToplevelSurfaceData},
    },
};

use crate::{state::Dashi, wm::Windows};

/// Should be called on `WlSurface::commit`. New windows are not in the space
/// until the shell places them, so toplevels are found in the registry.
pub(crate) fn handle_commit(popups: &mut PopupManager, windows: &Windows, surface: &WlSurface) {
    // Handle toplevel commits: the first configure, which lets the client draw.
    if let Some(entry) = windows.by_surface(surface) {
        let initial_configure_sent = with_states(surface, |states| {
            states
                .data_map
                .get::<XdgToplevelSurfaceData>()
                .and_then(|data| data.lock().ok())
                .is_some_and(|data| data.initial_configure_sent)
        });

        if let Some(toplevel) = entry.window.toplevel().filter(|_| !initial_configure_sent) {
            toplevel.send_configure();
        }
    }

    // Handle popup commits.
    popups.commit(surface);
    if let Some(popup) = popups.find_popup(surface) {
        match popup {
            PopupKind::Xdg(ref xdg) => {
                if !xdg.is_initial_configure_sent() {
                    // NOTE: This should never fail as the initial configure is always
                    // allowed.
                    if let Err(error) = xdg.send_configure() {
                        tracing::warn!(?error, "initial popup configure");
                    }
                }
            }
            PopupKind::InputMethod(ref _input_method) => {}
        }
    }
}

impl Dashi {
    /// Constrain a menu to the screen holding its xdg_positioner anchor.
    pub(super) fn unconstrain_popup(&self, popup: &PopupSurface) {
        let kind = PopupKind::Xdg(popup.clone());
        let Ok(root) = find_popup_root_surface(&kind) else {
            return;
        };
        let Some(window) = self
            .space
            .elements()
            .find(|w| w.toplevel().is_some_and(|t| t.wl_surface() == &root))
        else {
            return;
        };

        let Some(frame) = self.space.element_geometry(window) else {
            return;
        };
        // Both the anchor and the constraint rectangle are relative to the
        // immediate parent. A submenu may be on a different screen than the
        // middle of the toplevel. Work in logical coordinates throughout.
        let parent = frame.loc + get_popup_toplevel_coords(&kind);
        popup.with_pending_state(|state| {
            let positioner = state.positioner;
            // A right or bottom edge is just outside the anchor rectangle.
            // Sample just inside it so the last pixel stays on this screen.
            let mut bounds = positioner.anchor_rect;
            bounds.size.w = bounds.size.w.saturating_sub(1).max(0);
            bounds.size.h = bounds.size.h.saturating_sub(1).max(0);
            let anchor = parent + positioner.get_anchor_point().constrain(bounds);
            let screens = self
                .space
                .outputs()
                .filter_map(|o| self.space.output_geometry(o));
            // An off-screen anchor (for example, in a gap between screens)
            // belongs with the visible part of its parent window.
            let target = screens.max_by_key(|screen| {
                let area = screen
                    .intersection(frame)
                    .map_or(0, |r| i64::from(r.size.w) * i64::from(r.size.h));
                (screen.contains(anchor), area)
            });
            if let Some(mut target) = target {
                target.loc -= parent;
                state.geometry = positioner.get_unconstrained_geometry(target);
            }
        });
    }
}
