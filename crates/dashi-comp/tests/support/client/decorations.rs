//! Test windows that say how they are framed: by KDE's server-decoration protocol, as GTK 3 and
//! GTK 4 do (dashi-comp's frame for a window without a header bar of its own, none for one with),
//! or by xdg-decoration, as Qt does for every framed window.

use std::path::Path;

use wayland_client::delegate_noop;
use wayland_protocols::xdg::decoration::zv1::client::{
    zxdg_decoration_manager_v1::ZxdgDecorationManagerV1,
    zxdg_toplevel_decoration_v1::{self, ZxdgToplevelDecorationV1},
};
use wayland_protocols_misc::server_decoration::client::{
    org_kde_kwin_server_decoration::{Mode, OrgKdeKwinServerDecoration},
    org_kde_kwin_server_decoration_manager::OrgKdeKwinServerDecorationManager,
};

use super::{Client, State};

impl Client {
    /// A window that asks, before it first draws, for dashi-comp's frame (`framed`) or to draw
    /// its own, as GTK announces it right after making its toplevel.
    pub fn open_kde(
        runtime_dir: &Path,
        display: &str,
        app_id: &str,
        title: &str,
        framed: bool,
    ) -> Self {
        let mut client = Self::open(runtime_dir, display, app_id, title);
        let qh = client.queue.handle();
        let manager: OrgKdeKwinServerDecorationManager = client
            .globals
            .bind(&qh, 1..=1, ())
            .expect("org_kde_kwin_server_decoration_manager");
        if let Some(surface) = &client.state.surface {
            let decoration = manager.create(surface, &qh, ());
            decoration.request_mode(if framed { Mode::Server } else { Mode::Client });
        }
        client.roundtrip();
        client
    }

    /// A window that asks by xdg-decoration for the compositor's frame (`framed`, as Qt does
    /// unless it is frameless) or to draw its own, before it first draws.
    pub fn open_xdg_decorated(
        runtime_dir: &Path,
        display: &str,
        app_id: &str,
        title: &str,
        framed: bool,
    ) -> Self {
        let mut client = Self::open(runtime_dir, display, app_id, title);
        let qh = client.queue.handle();
        let manager: ZxdgDecorationManagerV1 = client
            .globals
            .bind(&qh, 1..=1, ())
            .expect("zxdg_decoration_manager_v1");
        let decoration = manager.get_toplevel_decoration(&client.toplevel, &qh, ());
        decoration.set_mode(if framed {
            zxdg_toplevel_decoration_v1::Mode::ServerSide
        } else {
            zxdg_toplevel_decoration_v1::Mode::ClientSide
        });
        client.roundtrip();
        client
    }
}

delegate_noop!(State: ignore ZxdgDecorationManagerV1);
delegate_noop!(State: ignore ZxdgToplevelDecorationV1);
delegate_noop!(State: ignore OrgKdeKwinServerDecorationManager);
delegate_noop!(State: ignore OrgKdeKwinServerDecoration);
