//! KDE's server-decoration protocol, the only way GTK 3 and GTK 4 ask for dashi-comp's title bar:
//! for a window without a header bar of its own (M4, D1281). Served from Dashi's own definition,
//! protocols/server-decoration.xml (MIT), written clean room from docs/specs/kde-server-decoration.md:
//! KDE's file is LGPL, and none of it is built into dashi-comp (D1284).
//!
//! A new decoration starts in the default mode, dashi-comp's frame; the client's request_mode is
//! final (the frame for Server, none for Client or None); once released, the surface is as if it
//! had never asked. xdg-decoration still wins where a window made one (wm/decor.rs).

use std::sync::atomic::{AtomicBool, Ordering};

use smithay::{
    reexports::wayland_server::{
        Client, DataInit, Dispatch, DisplayHandle, GlobalDispatch, New, Resource, WEnum, Weak,
        protocol::wl_surface::WlSurface,
    },
    wayland::compositor::with_states,
};

use crate::state::Dashi;

/// The bindings wayland-scanner (MIT) generates from Dashi's definition.
#[allow(
    dead_code,
    non_upper_case_globals,
    non_camel_case_types,
    unused_imports,
    clippy::all
)]
mod generated {
    use wayland_server;
    use wayland_server::protocol::*;

    pub mod __interfaces {
        use wayland_server::protocol::__interfaces::*;
        wayland_scanner::generate_interfaces!("protocols/server-decoration.xml");
    }
    use self::__interfaces::*;

    wayland_scanner::generate_server_code!("protocols/server-decoration.xml");
}

use generated::{
    org_kde_kwin_server_decoration as decoration, org_kde_kwin_server_decoration_manager as manager,
};

pub(crate) fn create_global(dh: &DisplayHandle) {
    dh.create_global::<Dashi, manager::OrgKdeKwinServerDecorationManager, ()>(1, ());
}

/// Whether a surface asked for dashi-comp's frame by this protocol.
#[derive(Default)]
struct KdeFramed(AtomicBool);

/// Whether `surface` asked for dashi-comp's frame by KDE's protocol (GTK's way): false until it
/// made a decoration object, for one that asked to draw its own, and once it let it go.
pub(crate) fn kde_framed(surface: &WlSurface) -> bool {
    with_states(surface, |states| {
        states
            .data_map
            .get::<KdeFramed>()
            .is_some_and(|mode| mode.0.load(Ordering::Relaxed))
    })
}

impl Dashi {
    fn set_kde_framed(&mut self, surface: &Weak<WlSurface>, framed: bool) {
        // A surface already gone has no frame to change.
        let Ok(surface) = surface.upgrade() else {
            return;
        };
        with_states(&surface, |states| {
            states
                .data_map
                .insert_if_missing_threadsafe(KdeFramed::default);
            if let Some(mode) = states.data_map.get::<KdeFramed>() {
                mode.0.store(framed, Ordering::Relaxed);
            }
        });
        self.update_decor(&surface);
    }
}

impl GlobalDispatch<manager::OrgKdeKwinServerDecorationManager, ()> for Dashi {
    /// A client hears the default mode as it binds: the frame. GTK asks for it only when it is.
    fn bind(
        _state: &mut Self,
        _dh: &DisplayHandle,
        _client: &Client,
        resource: New<manager::OrgKdeKwinServerDecorationManager>,
        _global_data: &(),
        data_init: &mut DataInit<'_, Self>,
    ) {
        let global = data_init.init(resource, ());
        global.default_mode(manager::Mode::Server);
    }
}

impl Dispatch<manager::OrgKdeKwinServerDecorationManager, ()> for Dashi {
    /// A new decoration starts in the default mode, the frame, and hears it.
    fn request(
        state: &mut Self,
        _client: &Client,
        _global: &manager::OrgKdeKwinServerDecorationManager,
        request: manager::Request,
        _data: &(),
        _dh: &DisplayHandle,
        data_init: &mut DataInit<'_, Self>,
    ) {
        match request {
            manager::Request::Create { id, surface } => {
                let surface = surface.downgrade();
                let object = data_init.init(id, surface.clone());
                object.mode(decoration::Mode::Server);
                state.set_kde_framed(&surface, true);
            }
        }
    }
}

impl Dispatch<decoration::OrgKdeKwinServerDecoration, Weak<WlSurface>> for Dashi {
    /// The client's answer is final: the frame for Server, none for Client (it draws its own) or
    /// None (it wants none); it hears its mode back. Released, the surface asks nothing.
    fn request(
        state: &mut Self,
        _client: &Client,
        object: &decoration::OrgKdeKwinServerDecoration,
        request: decoration::Request,
        surface: &Weak<WlSurface>,
        _dh: &DisplayHandle,
        _data_init: &mut DataInit<'_, Self>,
    ) {
        match request {
            decoration::Request::RequestMode { mode } => {
                if let WEnum::Value(mode) = mode {
                    object.mode(mode);
                }
                let framed = matches!(mode, WEnum::Value(decoration::Mode::Server));
                state.set_kde_framed(surface, framed);
            }
            decoration::Request::Release => state.set_kde_framed(surface, false),
        }
    }
}

#[cfg(test)]
mod tests {
    use smithay::reexports::wayland_server::{
        Resource,
        backend::protocol::{AllowNull, ArgumentType, MessageDesc},
    };

    use super::{decoration, manager};

    type Message = (&'static str, &'static [ArgumentType], bool);

    /// An interface's requests or events by opcode: each one's name, arguments, and whether it
    /// destroys the object.
    fn messages(list: &'static [MessageDesc]) -> Vec<Message> {
        list.iter()
            .map(|message| (message.name, message.signature, message.is_destructor))
            .collect()
    }

    /// The wire is docs/specs/kde-server-decoration.md's, which GTK speaks: each interface's
    /// name and version, its messages by opcode with their arguments, and the modes' values.
    #[test]
    fn the_wire_is_the_specs() {
        let global = manager::OrgKdeKwinServerDecorationManager::interface();
        assert_eq!(
            (global.name, global.version),
            ("org_kde_kwin_server_decoration_manager", 1)
        );
        let create: &[ArgumentType] = &[ArgumentType::NewId, ArgumentType::Object(AllowNull::No)];
        assert_eq!(messages(global.requests), [("create", create, false)]);
        let made = global.requests[0].child_interface.map(|made| made.name);
        assert_eq!(made, Some("org_kde_kwin_server_decoration"));
        let named: Vec<_> = global.requests[0]
            .arg_interfaces
            .iter()
            .map(|arg| arg.name)
            .collect();
        assert!(named.contains(&"wl_surface"), "{named:?}");
        let mode: &[ArgumentType] = &[ArgumentType::Uint];
        assert_eq!(messages(global.events), [("default_mode", mode, false)]);

        let object = decoration::OrgKdeKwinServerDecoration::interface();
        assert_eq!(
            (object.name, object.version),
            ("org_kde_kwin_server_decoration", 1)
        );
        assert_eq!(
            messages(object.requests),
            [("release", &[][..], true), ("request_mode", mode, false)]
        );
        assert_eq!(messages(object.events), [("mode", mode, false)]);

        let modes = [
            manager::Mode::None,
            manager::Mode::Client,
            manager::Mode::Server,
        ];
        assert_eq!(modes.map(u32::from), [0, 1, 2]);
        let modes = [
            decoration::Mode::None,
            decoration::Mode::Client,
            decoration::Mode::Server,
        ];
        assert_eq!(modes.map(u32::from), [0, 1, 2]);
    }
}
