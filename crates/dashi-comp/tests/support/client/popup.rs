//! A real xdg_popup, positioned the way an app positions its context menu.

use std::sync::Mutex;

use wayland_client::{
    Connection, Dispatch, Proxy, QueueHandle, delegate_noop, protocol::wl_surface,
};
use wayland_protocols::xdg::shell::client::{xdg_popup, xdg_positioner, xdg_surface};

use super::{Client, State, fill};

type Location = Mutex<Option<(i32, i32)>>;

pub struct Menu {
    surface: wl_surface::WlSurface,
    xdg: xdg_surface::XdgSurface,
    popup: xdg_popup::XdgPopup,
}

impl Menu {
    pub fn at(&self) -> (i32, i32) {
        self.popup
            .data::<Location>()
            .unwrap()
            .lock()
            .unwrap()
            .expect("popup configured")
    }
}

impl Client {
    fn positioner(&self, x: i32, y: i32) -> xdg_positioner::XdgPositioner {
        use xdg_positioner::{Anchor, ConstraintAdjustment as Adjust, Gravity};
        let positioner = self.wm_base.create_positioner(&self.queue.handle(), ());
        positioner.set_size(120, 80);
        positioner.set_anchor_rect(x, y, 1, 1);
        // Electron gives a one-pixel anchor and allows horizontal sliding,
        // vertical flipping and resizing (T3 Code's text editing menu).
        positioner.set_anchor(Anchor::BottomLeft);
        positioner.set_gravity(Gravity::BottomRight);
        positioner.set_constraint_adjustment(Adjust::SlideX | Adjust::FlipY | Adjust::ResizeY);
        positioner
    }

    pub fn menu(&mut self, parent: Option<&Menu>, x: i32, y: i32) -> Menu {
        let qh = self.queue.handle();
        let surface = self.compositor.create_surface(&qh, ());
        let xdg = self.wm_base.get_xdg_surface(&surface, &qh, ());
        let parent = parent.map_or(&self.xdg, |menu| &menu.xdg);
        let positioner = self.positioner(x, y);
        let popup = xdg.get_popup(Some(parent), &positioner, &qh, Location::default());
        positioner.destroy();
        surface.commit();
        self.roundtrip();
        fill(&surface, self.state.shm.as_ref().unwrap(), (120, 80), &qh);
        self.roundtrip();
        Menu {
            surface,
            xdg,
            popup,
        }
    }

    pub fn reposition(&mut self, menu: &Menu, x: i32, y: i32) {
        let positioner = self.positioner(x, y);
        menu.popup.reposition(&positioner, 1);
        positioner.destroy();
        self.roundtrip();
        menu.surface.commit();
        self.roundtrip();
    }
}

impl Dispatch<xdg_popup::XdgPopup, Location> for State {
    fn event(
        _: &mut Self,
        _: &xdg_popup::XdgPopup,
        event: xdg_popup::Event,
        at: &Location,
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let xdg_popup::Event::Configure { x, y, .. } = event {
            *at.lock().unwrap() = Some((x, y));
        }
    }
}

impl Dispatch<xdg_surface::XdgSurface, ()> for State {
    fn event(
        _: &mut Self,
        xdg: &xdg_surface::XdgSurface,
        event: xdg_surface::Event,
        _: &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let xdg_surface::Event::Configure { serial } = event {
            xdg.ack_configure(serial);
        }
    }
}

delegate_noop!(State: ignore xdg_positioner::XdgPositioner);
