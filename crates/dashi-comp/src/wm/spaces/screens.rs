//! Spaces and screens: the rows follow the screens there are (one that goes
//! lends its row to the first screen left, rows.rs), the windows follow their
//! Spaces on and off screen, and a window that crosses to another screen joins
//! the Space showing there (decisions.md D1640, D1643).

use smithay::utils::{Logical, Point, Rectangle};

use super::RowKey;
use crate::{
    ipc::protocol::Event,
    state::Dashi,
    wm::windows::{Shown, WindowId},
};

impl Dashi {
    /// The name of the screen the pointer is on.
    pub(crate) fn pointer_output_name(&self) -> Option<String> {
        let at = self.seat.get_pointer()?.current_location();
        self.space
            .output_under(at)
            .next()
            .map(|output| output.name())
    }

    /// Screen `name`'s frame, global logical.
    pub(crate) fn output_frame(&self, name: &str) -> Option<Rectangle<i32, Logical>> {
        let output = self.space.outputs().find(|output| output.name() == name)?;
        self.space.output_geometry(output)
    }

    /// The Space that shows where point `at` is (on its screen); else the one the pointer's shows.
    pub(crate) fn space_shown_at(&self, at: Point<i32, Logical>) -> usize {
        self.space
            .output_under(at.to_f64())
            .next()
            .and_then(|output| self.spaces.rows.shown_on(&output.name()))
            .unwrap_or_else(|| self.current_space())
    }

    /// After each turn of the loop: the rows follow the screens, and windows their screen.
    pub(crate) fn follow_screens(&mut self) {
        let present: Vec<String> = self.space.outputs().map(|output| output.name()).collect();
        if self.spaces.rows.unchanged(&present) {
            if self.spaces.rows.per_screen() {
                self.settle_crossed();
            }
            return;
        }
        // A screen back on another connector is the same screen, by its make, model and serial (as D533 keys it).
        for output in self.space.outputs() {
            let identity = identity_of(output);
            let name = output.name();
            let gone = self
                .spaces
                .known
                .iter()
                .find(|(other, id)| *id == identity && *other != name && !present.contains(other))
                .map(|(other, _)| other.clone());
            if let Some(gone) = gone {
                self.spaces.rows.rename(&gone, &name);
            }
            self.spaces.known.retain(|(other, _)| *other != name);
            self.spaces.known.push((name, identity));
        }
        if self.spaces.rows.set_present(present) {
            self.spaces.slides.clear();
            self.restage();
            self.emit_space(self.current_space(), None);
        }
        if self.spaces.rows.per_screen() {
            self.settle_crossed();
        }
    }

    /// Every window on screen or off as its Space shows or not (after the rows changed).
    pub(crate) fn restage(&mut self) {
        let ids: Vec<WindowId> = self.windows.ids().collect();
        let (leaving, arriving): (Vec<WindowId>, Vec<WindowId>) = ids.into_iter().partition(|id| {
            self.windows
                .get(*id)
                .is_some_and(|e| !self.spaces.shows(e.space))
        });
        for id in leaving {
            let focused = self
                .windows
                .get(id)
                .is_some_and(|e| self.is_focused(&e.window));
            self.park(id);
            if focused {
                self.focus_topmost();
            }
        }
        // Back to front, so each is mapped over the ones behind it.
        let mut arriving: Vec<WindowId> = arriving
            .into_iter()
            .filter(|id| {
                self.windows.get(*id).is_some_and(|e| {
                    e.shown == Shown::Normal && self.space.element_location(&e.window).is_none()
                })
            })
            .collect();
        let order: Vec<WindowId> = self.windows.ids().collect();
        arriving.sort_by_key(|id| order.iter().position(|each| each == id));
        for id in arriving {
            self.unpark(id);
        }
    }

    /// A window on screen whose middle is now on another screen than its Space's (dragged,
    /// tiled, or sent there) joins the Space that shows there. Not while held, flying or sliding.
    fn settle_crossed(&mut self) {
        if self.spaces.sliding() || self.overview.is_some() {
            return;
        }
        let mut moves: Vec<(WindowId, usize)> = Vec::new();
        for window in self.space.elements() {
            let Some(entry) = self.windows.by_window(window) else {
                continue;
            };
            if self.goes_along(entry.id) || self.motion.flights.contains_key(&entry.id) {
                continue;
            }
            let Some(frame) = self.space.element_geometry(window) else {
                continue;
            };
            let middle = frame.loc.to_f64() + frame.size.to_f64().downscale(2.0).to_point();
            let Some(output) = self.space.output_under(middle).next() else {
                continue;
            };
            let here: Option<RowKey> = self.spaces.rows.row_on(&output.name());
            let Some(here) = here else {
                continue;
            };
            if self.spaces.rows.row_of(entry.space) == Some(&here) {
                continue;
            }
            if let Some(space) = self.spaces.rows.shown_in(&here) {
                moves.push((entry.id, space));
            }
        }
        for (id, space) in moves {
            if let Some(entry) = self.windows.get_mut(id) {
                entry.space = space;
                if entry.announced {
                    self.ipc.emit(Event::window_space(id, space));
                }
            }
        }
    }

    /// The screens row `row` is on look again for a while, and no other wakes for it (a slide).
    pub(crate) fn wake_row(&mut self, row: &RowKey) {
        match row {
            Some(name) => self.wakes.aim(name.clone()),
            None => self.wakes.poke(),
        }
    }
}

/// A screen's identity across connectors: its make, model and serial (the shell's `identityOf`).
fn identity_of(output: &smithay::output::Output) -> String {
    let properties = output.physical_properties();
    let serial = output
        .user_data()
        .get::<crate::backend::udev::Serial>()
        .map(|s| s.0.clone())
        .unwrap_or_default();
    format!("{}|{}|{}", properties.make, properties.model, serial)
}
