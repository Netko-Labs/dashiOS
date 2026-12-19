//! Where the compositor hears a mouse's reports for the trail (trail.rs), and
//! where it draws the pointer and what hangs from it. Only the drawing moves:
//! clicks, hover, focus, grabs and what apps hear keep the true place.

use std::time::Duration;

use smithay::{
    backend::input::{Device, Event, InputBackend},
    desktop::Window,
    utils::{Clock, Logical, Monotonic, Point},
};

use super::trail::Source;
use crate::{
    state::Dashi,
    wm::grabs::{ResizeSurfaceGrab, move_grab::MoveSurfaceGrab},
};

/// An event time further than this from the clock is on another clock (a
/// nested session's): the report counts as made when it came.
const OTHER_CLOCK: Duration = Duration::from_millis(50);

fn now() -> Duration {
    Duration::from(Clock::<Monotonic>::new().now())
}

impl Dashi {
    /// A relative motion moved the pointer from `from` to `to`.
    pub(crate) fn trail_motion<I: InputBackend>(
        &mut self,
        event: &I::PointerMotionEvent,
        from: Point<f64, Logical>,
        to: Point<f64, Logical>,
    ) {
        let clock = now();
        let made = Duration::from_micros(event.time());
        let at = if made.abs_diff(clock) > OTHER_CLOCK {
            clock
        } else {
            made
        };
        let source = Source {
            device: event.device().id(),
            screen: self.space.output_under(to).next().map(|o| o.name()),
        };
        self.pointer_trail.report(at, from, to, &source);
        self.pointer_trail
            .measure_contrast(self.input_settings.mouse.reduce_pointer_trails == Some(true));
    }

    /// The pointer starts afresh: an absolute device, a lock.
    pub(crate) fn trail_afresh(&mut self) {
        self.pointer_trail.afresh();
    }

    /// Where the pointer at `truth` is drawn now: the trail's place, unless
    /// the person turned it off (`input` mouse `smoothing`) or a window is
    /// being resized (its edge follows the true place).
    pub(crate) fn drawn_pointer(&self, truth: Point<f64, Logical>) -> Point<f64, Logical> {
        if self.input_settings.mouse.smoothing == Some(false) || self.resizing() {
            return truth;
        }
        self.pointer_trail.place(now(), truth)
    }

    /// Only the visible pointer changes. Keep resize edges at full contrast.
    pub(crate) fn pointer_opacity(&self, truth: Point<f64, Logical>) -> f32 {
        if self.input_settings.mouse.reduce_pointer_trails != Some(true)
            || self.resize_cursor.is_some()
            || self.resizing()
        {
            return 1.0;
        }
        self.pointer_trail.opacity(now(), truth)
    }

    /// How far the pointer is drawn from its true place.
    pub(crate) fn drawn_shift(&self) -> Point<f64, Logical> {
        let Some(truth) = self.seat.get_pointer().map(|p| p.current_location()) else {
            return Point::default();
        };
        self.drawn_pointer(truth) - truth
    }

    /// The window a move carries under the pointer, past its slop, and how
    /// far it is drawn from its place: as far as the pointer is from its own.
    pub(crate) fn carried_shift(&self) -> Option<(Window, Point<i32, Logical>)> {
        let pointer = self.seat.get_pointer()?;
        let window = pointer
            .with_grab(|_, grab| {
                grab.downcast_ref::<MoveSurfaceGrab>()
                    .filter(|grab| grab.moving)
                    .map(|grab| grab.window.clone())
            })
            .flatten()?;
        Some((window, self.drawn_shift().to_i32_round()))
    }

    fn resizing(&self) -> bool {
        self.seat.get_pointer().is_some_and(|pointer| {
            pointer
                .with_grab(|_, grab| grab.is::<ResizeSurfaceGrab>())
                .unwrap_or(false)
        })
    }
}
