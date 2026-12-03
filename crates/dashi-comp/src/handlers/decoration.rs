//! Window decorations: dashi-comp draws a window's title bar unless its client
//! draws its own. A client says which by xdg-decoration (Qt, Chromium, SDL),
//! or by KDE's older server-decoration protocol, the only one GTK 3 and GTK 4
//! speak: they ask for dashi-comp's frame for a window without a header bar
//! of their own, and say they draw their own for one with (M4, D1281).

use std::sync::atomic::{AtomicBool, Ordering};

use smithay::{
    delegate_kde_decoration, delegate_xdg_decoration,
    reexports::{
        wayland_protocols::xdg::decoration::zv1::server::zxdg_toplevel_decoration_v1::Mode,
        wayland_protocols_misc::server_decoration::server::org_kde_kwin_server_decoration::{
            Mode as KdeMode, OrgKdeKwinServerDecoration,
        },
        wayland_server::{WEnum, protocol::wl_surface::WlSurface},
    },
    wayland::{
        compositor::with_states,
        shell::{
            kde::decoration::{KdeDecorationHandler, KdeDecorationState},
            xdg::{ToplevelSurface, decoration::XdgDecorationHandler},
        },
    },
};

use crate::state::Dashi;

fn set_mode(toplevel: &ToplevelSurface, mode: Mode) {
    toplevel.with_pending_state(|state| state.decoration_mode = Some(mode));
    if toplevel.is_initial_configure_sent() {
        toplevel.send_pending_configure();
    }
}

impl XdgDecorationHandler for Dashi {
    fn new_decoration(&mut self, toplevel: ToplevelSurface) {
        set_mode(&toplevel, Mode::ServerSide);
    }

    fn request_mode(&mut self, toplevel: ToplevelSurface, mode: Mode) {
        set_mode(&toplevel, mode);
    }

    fn unset_mode(&mut self, toplevel: ToplevelSurface) {
        set_mode(&toplevel, Mode::ServerSide);
    }
}

delegate_xdg_decoration!(Dashi);

/// A surface's KDE decoration mode: whether it asked for dashi-comp's frame.
#[derive(Default)]
struct KdeFramed(AtomicBool);

fn set_kde_framed(surface: &WlSurface, framed: bool) {
    with_states(surface, |states| {
        states
            .data_map
            .insert_if_missing_threadsafe(KdeFramed::default);
        if let Some(mode) = states.data_map.get::<KdeFramed>() {
            mode.0.store(framed, Ordering::Relaxed);
        }
    });
}

/// Whether `surface` asked for dashi-comp's frame by KDE's protocol (GTK's
/// way): false until it made a decoration object, and for one that asked to
/// draw its own.
pub(crate) fn kde_framed(surface: &WlSurface) -> bool {
    with_states(surface, |states| {
        states
            .data_map
            .get::<KdeFramed>()
            .is_some_and(|mode| mode.0.load(Ordering::Relaxed))
    })
}

impl KdeDecorationHandler for Dashi {
    fn kde_decoration_state(&self) -> &KdeDecorationState {
        &self.kde_decoration_state
    }

    /// A new decoration starts in the default mode, the frame, and hears it.
    fn new_decoration(&mut self, surface: &WlSurface, decoration: &OrgKdeKwinServerDecoration) {
        decoration.mode(KdeMode::Server);
        set_kde_framed(surface, true);
        self.update_decor(surface);
    }

    /// The client's answer is final: the frame for Server, none for Client
    /// (it draws its own) or None (it wants none); it hears its mode back.
    fn request_mode(
        &mut self,
        surface: &WlSurface,
        decoration: &OrgKdeKwinServerDecoration,
        mode: WEnum<KdeMode>,
    ) {
        let framed = matches!(mode, WEnum::Value(KdeMode::Server));
        if let WEnum::Value(mode) = mode {
            decoration.mode(mode);
        }
        set_kde_framed(surface, framed);
        self.update_decor(surface);
    }

    fn release(&mut self, _decoration: &OrgKdeKwinServerDecoration, surface: &WlSurface) {
        set_kde_framed(surface, false);
        self.update_decor(surface);
    }
}

delegate_kde_decoration!(Dashi);
