//! A test popup, as a right-click menu is: an xdg_popup of the first window,
//! anchored at a point in it, that may slide and flip to stay on screen, and
//! hears where it goes and the fractional scale it should draw at.

use std::sync::{Arc, Mutex};

use wayland_client::{Connection, Dispatch, QueueHandle, delegate_noop};
use wayland_protocols::{
    wp::fractional_scale::v1::client::{
        wp_fractional_scale_manager_v1::WpFractionalScaleManagerV1,
        wp_fractional_scale_v1::{self, WpFractionalScaleV1},
    },
    xdg::shell::client::{
        xdg_popup::{self, XdgPopup},
        xdg_positioner::{Anchor, ConstraintAdjustment, Gravity, XdgPositioner},
    },
};

use super::{Client, State};

/// What a popup heard: where it was put (x, y, width, height, from the
/// window's geometry), and each preferred scale, in 120ths.
#[derive(Default)]
pub struct Heard {
    pub placed: Option<(i32, i32, i32, i32)>,
    pub scales: Vec<u32>,
}

pub type Popup = Arc<Mutex<Heard>>;

impl Client {
    /// Open a menu `size` big at `at` in the first window (its geometry's coordinates).
    pub fn open_popup(&mut self, at: (i32, i32), size: (i32, i32)) -> Popup {
        let qh = self.queue.handle();
        let heard = Popup::default();
        let scales: WpFractionalScaleManagerV1 = self
            .globals
            .bind(&qh, 1..=1, ())
            .expect("wp_fractional_scale_manager_v1");
        let surface = self.compositor.create_surface(&qh, ());
        scales.get_fractional_scale(&surface, &qh, heard.clone());
        let positioner = self.wm_base.create_positioner(&qh, ());
        positioner.set_size(size.0, size.1);
        positioner.set_anchor_rect(at.0, at.1, 1, 1);
        positioner.set_anchor(Anchor::TopLeft);
        positioner.set_gravity(Gravity::BottomRight);
        positioner.set_constraint_adjustment(
            ConstraintAdjustment::SlideX
                | ConstraintAdjustment::SlideY
                | ConstraintAdjustment::FlipX
                | ConstraintAdjustment::FlipY,
        );
        // Not a dialog's number: its configures are acked and nothing else.
        let xdg = self.wm_base.get_xdg_surface(&surface, &qh, usize::MAX);
        xdg.get_popup(Some(&self.xdg), &positioner, &qh, heard.clone());
        surface.commit();
        self.roundtrip();
        heard
    }
}

impl Dispatch<XdgPopup, Popup> for State {
    fn event(
        _: &mut Self,
        _: &XdgPopup,
        event: xdg_popup::Event,
        heard: &Popup,
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let xdg_popup::Event::Configure {
            x,
            y,
            width,
            height,
        } = event
        {
            heard.lock().unwrap().placed = Some((x, y, width, height));
        }
    }
}

impl Dispatch<WpFractionalScaleV1, Popup> for State {
    fn event(
        _: &mut Self,
        _: &WpFractionalScaleV1,
        event: wp_fractional_scale_v1::Event,
        heard: &Popup,
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let wp_fractional_scale_v1::Event::PreferredScale { scale } = event {
            heard.lock().unwrap().scales.push(scale);
        }
    }
}

delegate_noop!(State: ignore WpFractionalScaleManagerV1);
delegate_noop!(State: ignore XdgPositioner);
