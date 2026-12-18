//! dashi-chrome-v1 (protocols/dashi-chrome-v1.xml): an app asks for the
//! "unified" style, its content running to the top edge with only the traffic
//! lights over it (mirin's Metal host does, for `titleBar: "unified"`), and
//! from version 4 hides those lights for a while and from version 6 places
//! them (a sidebar on the right, or floating in); and, from version 2, any
//! surface's panes of glass (dashi_glass.rs; version 5 untints a pane).

#![allow(
    non_upper_case_globals,
    non_camel_case_types,
    unused_imports,
    clippy::all
)]

pub(crate) mod generated {
    use wayland_protocols::xdg::shell::server::*;
    use wayland_server;
    use wayland_server::protocol::*;

    pub mod __interfaces {
        use wayland_protocols::xdg::shell::server::__interfaces::*;
        use wayland_server::protocol::__interfaces::*;
        wayland_scanner::generate_interfaces!("protocols/dashi-chrome-v1.xml");
    }
    use self::__interfaces::*;

    wayland_scanner::generate_server_code!("protocols/dashi-chrome-v1.xml");
}

use generated::{dashi_chrome_manager_v1, dashi_chrome_v1};
use smithay::reexports::wayland_server::{
    Client, DataInit, Dispatch, DisplayHandle, GlobalDispatch, New, Resource,
    protocol::wl_surface::WlSurface,
};

use crate::state::Dashi;

/// A toplevel's chrome object: the surface it is for (none when the toplevel was already gone).
pub(crate) struct ChromeData {
    pub surface: Option<WlSurface>,
}

pub(crate) fn create_global(dh: &DisplayHandle) {
    dh.create_global::<Dashi, dashi_chrome_manager_v1::DashiChromeManagerV1, ()>(6, ());
}

impl GlobalDispatch<dashi_chrome_manager_v1::DashiChromeManagerV1, ()> for Dashi {
    fn bind(
        _state: &mut Self,
        _dh: &DisplayHandle,
        _client: &Client,
        resource: New<dashi_chrome_manager_v1::DashiChromeManagerV1>,
        _global_data: &(),
        data_init: &mut DataInit<'_, Self>,
    ) {
        data_init.init(resource, ());
    }
}

impl Dispatch<dashi_chrome_manager_v1::DashiChromeManagerV1, ()> for Dashi {
    fn request(
        state: &mut Self,
        client: &Client,
        manager: &dashi_chrome_manager_v1::DashiChromeManagerV1,
        request: dashi_chrome_manager_v1::Request,
        _data: &(),
        dh: &DisplayHandle,
        data_init: &mut DataInit<'_, Self>,
    ) {
        match request {
            dashi_chrome_manager_v1::Request::GetChrome { id, toplevel } => {
                let Some(toplevel) = state.xdg_shell_state.get_toplevel(&toplevel) else {
                    // A toplevel that is already gone: the object does nothing.
                    data_init.init(id, ChromeData { surface: None });
                    return;
                };
                let surface = toplevel.wl_surface().clone();
                if state.chrome_objects.iter().any(|(s, _)| s == &surface) {
                    manager.post_error(
                        dashi_chrome_manager_v1::Error::ChromeExists,
                        "the toplevel already has a dashi_chrome_v1",
                    );
                    return;
                }
                let chrome = data_init.init(
                    id,
                    ChromeData {
                        surface: Some(surface.clone()),
                    },
                );
                state.chrome_objects.push((surface, chrome));
            }
            dashi_chrome_manager_v1::Request::GetGlass { id, surface } => {
                let taken = state
                    .glass
                    .objects
                    .iter()
                    .any(|(known, _)| known == &surface.downgrade());
                if taken {
                    manager.post_error(
                        dashi_chrome_manager_v1::Error::GlassExists,
                        "the surface already has a dashi_glass_v1",
                    );
                    return;
                }
                super::dashi_glass::make(state, dh, client, id, &surface, data_init);
            }
            dashi_chrome_manager_v1::Request::Destroy => {}
        }
    }
}

impl Dispatch<dashi_chrome_v1::DashiChromeV1, ChromeData> for Dashi {
    fn request(
        state: &mut Self,
        _client: &Client,
        chrome: &dashi_chrome_v1::DashiChromeV1,
        request: dashi_chrome_v1::Request,
        data: &ChromeData,
        _dh: &DisplayHandle,
        _data_init: &mut DataInit<'_, Self>,
    ) {
        match request {
            dashi_chrome_v1::Request::SetStyle { style } => {
                let unified = match style.into_result() {
                    Ok(dashi_chrome_v1::Style::Unified) => true,
                    Ok(dashi_chrome_v1::Style::Standard) => false,
                    _ => {
                        chrome
                            .post_error(dashi_chrome_v1::Error::InvalidStyle, "not a known style");
                        return;
                    }
                };
                if let Some(surface) = &data.surface {
                    state.set_unified(surface, unified);
                }
            }
            dashi_chrome_v1::Request::SetControlsVisible { visible } => {
                if let Some(surface) = &data.surface {
                    state.set_controls_visible(surface, visible != 0);
                }
            }
            dashi_chrome_v1::Request::SetControlsOrigin { x, y } => {
                if let Some(surface) = &data.surface {
                    state.set_controls_origin(surface, (x, y).into());
                }
            }
            dashi_chrome_v1::Request::Destroy => {
                state.chrome_objects.retain(|(_, object)| object != chrome);
                if let Some(surface) = &data.surface {
                    state.set_unified(surface, false);
                }
            }
        }
    }

    fn destroyed(
        state: &mut Self,
        _client: wayland_backend::server::ClientId,
        chrome: &dashi_chrome_v1::DashiChromeV1,
        _data: &ChromeData,
    ) {
        state.chrome_objects.retain(|(_, object)| object != chrome);
    }
}

/// Tell a unified window where its traffic lights are (an empty rectangle: none).
pub(crate) fn send_controls(
    chrome: &dashi_chrome_v1::DashiChromeV1,
    rect: Option<(i32, i32, i32, i32)>,
) {
    let (x, y, w, h) = rect.unwrap_or((0, 0, 0, 0));
    chrome.controls(x, y, w, h);
}

pub(crate) type ChromeObject = dashi_chrome_v1::DashiChromeV1;

/// The wire is frozen: a message's opcode is its place in the XML, and a
/// client built from an older copy sends the old numbers. A new request or
/// event goes after the last one (D1610). Version 5 put untint_pane before
/// clear, and an older client's clear arrived as untint_pane: a protocol
/// error that closed its windows.
#[cfg(test)]
mod wire {
    use super::generated::dashi_glass_v1 as glass;
    use super::generated::{dashi_chrome_manager_v1 as manager, dashi_chrome_v1 as chrome};

    #[test]
    fn every_message_keeps_the_opcode_it_shipped_with() {
        let released: [(&str, u16, u16); 13] = [
            ("manager.destroy", manager::REQ_DESTROY_OPCODE, 0),
            ("manager.get_chrome", manager::REQ_GET_CHROME_OPCODE, 1),
            ("manager.get_glass", manager::REQ_GET_GLASS_OPCODE, 2),
            ("chrome.destroy", chrome::REQ_DESTROY_OPCODE, 0),
            ("chrome.set_style", chrome::REQ_SET_STYLE_OPCODE, 1),
            (
                "chrome.set_controls_visible",
                chrome::REQ_SET_CONTROLS_VISIBLE_OPCODE,
                2,
            ),
            (
                "chrome.set_controls_origin",
                chrome::REQ_SET_CONTROLS_ORIGIN_OPCODE,
                3,
            ),
            ("chrome.controls", chrome::EVT_CONTROLS_OPCODE, 0),
            ("glass.destroy", glass::REQ_DESTROY_OPCODE, 0),
            ("glass.add_pane", glass::REQ_ADD_PANE_OPCODE, 1),
            ("glass.cut_pane", glass::REQ_CUT_PANE_OPCODE, 2),
            ("glass.clear", glass::REQ_CLEAR_OPCODE, 3),
            ("glass.untint_pane", glass::REQ_UNTINT_PANE_OPCODE, 4),
        ];
        for (message, opcode, shipped) in released {
            assert_eq!(opcode, shipped, "{message} moved on the wire");
        }
        assert_eq!(
            glass::EVT_DRAWING_OPCODE,
            0,
            "glass.drawing moved on the wire"
        );
        assert_eq!(glass::EVT_TONE_OPCODE, 1, "glass.tone moved on the wire");
    }
}
