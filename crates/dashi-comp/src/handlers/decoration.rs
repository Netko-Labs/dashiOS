//! Window decorations: dashi-comp draws a window's title bar unless its client
//! draws its own. A client says which by xdg-decoration (Qt, Chromium, SDL),
//! here, or by KDE's older server-decoration protocol, the only one GTK 3 and
//! GTK 4 speak (protocols/server_decoration.rs, from Dashi's own definition):
//! they ask for dashi-comp's frame for a window without a header bar of their
//! own, and say they draw their own for one with (M4, D1281, D1284).

use smithay::{
    delegate_xdg_decoration,
    reexports::wayland_protocols::xdg::decoration::zv1::server::zxdg_toplevel_decoration_v1::Mode,
    wayland::shell::xdg::{ToplevelSurface, decoration::XdgDecorationHandler},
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
