//! Test windows that say how they are framed: by KDE's server-decoration protocol, as GTK 3 and
//! GTK 4 do (dashi-comp's frame for a window without a header bar of its own, none for one with),
//! spoken from Dashi's own definition of it (protocols/server-decoration.xml, D1284), or by
//! xdg-decoration, as Qt does for every framed window.

use std::{
    path::Path,
    sync::{Arc, Mutex},
};

use wayland_client::{Connection, Dispatch, QueueHandle, delegate_noop};
use wayland_protocols::xdg::decoration::zv1::client::{
    zxdg_decoration_manager_v1::ZxdgDecorationManagerV1,
    zxdg_toplevel_decoration_v1::{self, ZxdgToplevelDecorationV1},
};

use super::{Client, State};

/// The client side of Dashi's definition, as wayland-scanner generates it.
#[allow(
    dead_code,
    non_camel_case_types,
    non_upper_case_globals,
    unused_imports
)]
#[allow(clippy::all)]
mod server_decoration {
    use wayland_client;
    use wayland_client::protocol::*;

    pub mod __interfaces {
        use wayland_client::protocol::__interfaces::*;
        wayland_scanner::generate_interfaces!("protocols/server-decoration.xml");
    }
    use self::__interfaces::*;

    wayland_scanner::generate_client_code!("protocols/server-decoration.xml");
}

use server_decoration::{
    org_kde_kwin_server_decoration::{self as decoration, OrgKdeKwinServerDecoration},
    org_kde_kwin_server_decoration_manager::{self as manager, OrgKdeKwinServerDecorationManager},
};

/// What a KDE window's manager and decoration heard, in order: each event's name and its mode.
pub type Heard = Arc<Mutex<Vec<(&'static str, u32)>>>;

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
        Self::open_kde_heard(runtime_dir, display, app_id, title, framed).0
    }

    /// `open_kde`'s window, and what it heard by KDE's protocol.
    pub fn open_kde_heard(
        runtime_dir: &Path,
        display: &str,
        app_id: &str,
        title: &str,
        framed: bool,
    ) -> (Self, Heard) {
        let mut client = Self::open(runtime_dir, display, app_id, title);
        let heard = Heard::default();
        let qh = client.queue.handle();
        let global: OrgKdeKwinServerDecorationManager = client
            .globals
            .bind(&qh, 1..=1, heard.clone())
            .expect("org_kde_kwin_server_decoration_manager");
        if let Some(surface) = &client.state.surface {
            let object = global.create(surface, &qh, heard.clone());
            object.request_mode(if framed {
                decoration::Mode::Server
            } else {
                decoration::Mode::Client
            });
        }
        client.roundtrip();
        (client, heard)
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

impl Dispatch<OrgKdeKwinServerDecorationManager, Heard> for State {
    fn event(
        _: &mut Self,
        _: &OrgKdeKwinServerDecorationManager,
        event: manager::Event,
        heard: &Heard,
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        match event {
            manager::Event::DefaultMode { mode } => {
                heard.lock().unwrap().push(("default_mode", mode.into()));
            }
        }
    }
}

impl Dispatch<OrgKdeKwinServerDecoration, Heard> for State {
    fn event(
        _: &mut Self,
        _: &OrgKdeKwinServerDecoration,
        event: decoration::Event,
        heard: &Heard,
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        match event {
            decoration::Event::Mode { mode } => heard.lock().unwrap().push(("mode", mode.into())),
        }
    }
}

delegate_noop!(State: ignore ZxdgDecorationManagerV1);
delegate_noop!(State: ignore ZxdgToplevelDecorationV1);
