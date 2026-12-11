//! Presses on what dashi-comp draws round a window: the traffic lights (close,
//! minimize, the square) and the title bar (drag to move, double-click). They
//! never reach the client. What the square and a double-click mean (Fill, its
//! own size again, full screen) is the shell's to decide: the compositor only
//! reports them, with ⌥ (`window-control`).

use crate::ipc::protocol::{Control, Event};
use std::time::{Duration, Instant};

use smithay::{
    desktop::{Window, layer_map_for_output},
    input::pointer::GrabStartData,
    utils::{Logical, Point, Serial},
    wayland::shell::wlr_layer::Layer,
};

use crate::{
    render::titlebar::{Part, part_at},
    state::Dashi,
    wm::{Shown, frame_of},
};

/// Two presses on a title bar this close together are a double-click.
const DOUBLE_CLICK: Duration = Duration::from_millis(400);

impl Dashi {
    /// The pointer moved: the title bar controls under it light up (and only those).
    pub(crate) fn hover_controls(&mut self, pos: Point<f64, Logical>) {
        let over = self
            .decoration_at(pos)
            .filter(|(_, _, part)| *part != Part::Bar)
            .map(|(id, _, part)| (id, part));
        for entry in self.windows.entries_mut() {
            let hover = over.filter(|(id, _)| *id == entry.id).map(|(_, part)| part);
            if entry.hover != hover {
                entry.hover = hover;
            }
        }
    }

    /// The window decoration at `pos`, when it is the topmost thing there.
    pub(crate) fn decoration_at(&self, pos: Point<f64, Logical>) -> Option<(u64, Window, Part)> {
        // Over a full-screen window the hidden menu bar is not in the way of its lights.
        if self.lock.locked || self.top_layer_at(pos) {
            return None;
        }
        for window in self.space.elements().rev() {
            let Some(entry) = self
                .windows
                .by_window(window)
                .filter(|entry| entry.announced)
            else {
                continue;
            };
            let Some(frame) = frame_of(self, window) else {
                continue;
            };
            if !frame.to_f64().contains(pos) {
                continue;
            }
            // Full screen, a title bar is gone, and so are lights the app hid: that strip is its own.
            let decor = entry.pressed_decor();
            let row = self.chrome_style.row;
            let at = pos - frame.loc.to_f64() - entry.lights_origin(row).to_f64();
            return part_at(at.x, at.y, frame.size.w, decor, row)
                .map(|part| (entry.id, window.clone(), part));
        }
        None
    }

    /// A press on a decoration: what it does. True when one was there.
    pub(crate) fn press_decoration(
        &mut self,
        pos: Point<f64, Logical>,
        button: u32,
        serial: Serial,
    ) -> bool {
        let Some((id, window, part)) = self.decoration_at(pos) else {
            return false;
        };
        let alt = self
            .seat
            .get_keyboard()
            .is_some_and(|keyboard| keyboard.modifier_state().alt);
        let control = |double: bool| Event::WindowControl {
            window: id,
            control: Control::Zoom,
            alt,
            double,
        };
        let result = match part {
            Part::Close | Part::Minimize | Part::Zoom => self.press_light(id, part),
            Part::Bar => {
                let double = self
                    .last_bar_press
                    .take()
                    .is_some_and(|(last, at)| last == id && at.elapsed() < DOUBLE_CLICK);
                let focused = self.focus_window(id);
                if double {
                    self.ipc.emit(control(true));
                } else {
                    self.last_bar_press = Some((id, Instant::now()));
                    self.start_move(window, pos, button, serial);
                }
                focused
            }
        };
        if let Err(error) = result {
            tracing::debug!(%error, "a press on a window's decoration");
        }
        true
    }

    /// A light pressed (the person's press, or an agent's click): close, minimize, or the
    /// square, reported to the shell. Never activation first, active window or not.
    pub(crate) fn press_light(&mut self, id: u64, part: Part) -> Result<(), String> {
        match part {
            Part::Close => self.close_window(id),
            Part::Minimize => self.park_window(id, Shown::Minimized),
            Part::Zoom => {
                let alt = self
                    .seat
                    .get_keyboard()
                    .is_some_and(|keyboard| keyboard.modifier_state().alt);
                let control = Event::WindowControl {
                    window: id,
                    control: Control::Zoom,
                    alt,
                    double: false,
                };
                self.ipc.emit(control);
                Ok(())
            }
            Part::Bar => Ok(()),
        }
    }

    /// The light of window `id` (`window`) at `pos`, whatever is above it there: where an agent,
    /// which acts on one window, clicks it.
    pub(crate) fn light_of(
        &self,
        id: u64,
        window: &Window,
        pos: Point<f64, Logical>,
    ) -> Option<Part> {
        let entry = self.windows.get(id)?;
        let decor = entry.pressed_decor();
        let frame = frame_of(self, window)?;
        let row = self.chrome_style.row;
        let at = pos - frame.loc.to_f64() - entry.lights_origin(row).to_f64();
        part_at(at.x, at.y, frame.size.w, decor, row).filter(|part| *part != Part::Bar)
    }

    /// A press away from any decoration: the keyboard goes to what was pressed.
    /// A layer that takes no keyboard (the Dock) leaves it where it was.
    pub(crate) fn focus_at(&mut self, at: Point<f64, Logical>, serial: Serial) {
        if self.lock.locked {
            let lock = self
                .space
                .output_under(at)
                .next()
                .and_then(|o| self.lock_surface_on(o))
                .map(|s| s.wl_surface().clone());
            if lock.is_some() {
                self.set_keyboard_focus(lock, serial);
            }
            return;
        }
        let top_layer = self
            .space
            .output_under(at)
            .next()
            .cloned()
            .and_then(|output| {
                let origin = self.space.output_geometry(&output)?.loc.to_f64();
                let layers = layer_map_for_output(&output);
                [Layer::Overlay, Layer::Top]
                    .into_iter()
                    .find_map(|layer| self.layer_at(&layers, layer, at - origin))
            });
        if let Some(layer) = top_layer {
            if layer.can_receive_keyboard_focus() {
                self.set_keyboard_focus(Some(layer.wl_surface().clone()), serial);
            }
            return;
        }
        let window = self
            .space
            .element_under(at)
            .map(|(window, _)| window.clone());
        match window.and_then(|window| self.windows.by_window(&window).map(|entry| entry.id)) {
            Some(id) => {
                let _ = self.focus_window(id);
            }
            None => {
                self.space.elements().for_each(|window| {
                    window.set_activated(false);
                });
                self.set_keyboard_focus(None, serial);
                self.configure_all();
            }
        }
    }

    /// Whether a shown top or overlay layer surface is under `at` (the menu bar, the Dock, the shell's sheets).
    pub(crate) fn top_layer_at(&self, at: Point<f64, Logical>) -> bool {
        let Some(output) = self.space.output_under(at).next() else {
            return false;
        };
        let Some(origin) = self.space.output_geometry(output).map(|g| g.loc.to_f64()) else {
            return false;
        };
        let top = self.shows_top_layers(output);
        let layers = layer_map_for_output(output);
        [Layer::Overlay, Layer::Top]
            .into_iter()
            .filter(|layer| top || *layer == Layer::Overlay)
            .any(|layer| self.layer_at(&layers, layer, at - origin).is_some())
    }

    pub(crate) fn start_move(
        &mut self,
        window: Window,
        pos: Point<f64, Logical>,
        button: u32,
        serial: Serial,
    ) {
        let (Some(pointer), Some(initial_window_location)) = (
            self.seat.get_pointer(),
            self.space.element_location(&window),
        ) else {
            return;
        };
        let start_data = GrabStartData {
            focus: None,
            button,
            location: pos,
        };
        self.begin_move(
            &pointer,
            start_data,
            window,
            initial_window_location,
            serial,
        );
    }
}
