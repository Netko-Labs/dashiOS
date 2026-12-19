//! xdg-shell's side of a commit: a new toplevel's or popup's first configure
//! (where a popup goes and the scale it draws at: popup_screen.rs).

use smithay::{
    desktop::{PopupKind, PopupManager},
    reexports::wayland_server::protocol::wl_surface::WlSurface,
    wayland::{compositor::with_states, shell::xdg::XdgToplevelSurfaceData},
};

use crate::wm::Windows;

/// Should be called on `WlSurface::commit`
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
