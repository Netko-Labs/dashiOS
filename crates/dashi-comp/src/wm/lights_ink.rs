//! Reading what is under a unified window's lights, so they sleep in an ink
//! that reads there (render/titlebar/ink.rs, D1546). The app's toolbar or
//! sidebar is its own (its own appearance, its own tint on its glass), so the
//! compositor looks: a picture of the lights' area, as the screen shows it,
//! read back off the GPU. A window is read again once it stops drawing for a
//! moment after a frame (or a move of its lights), at most once a second
//! while it keeps drawing; the ink changes only when the reading says so.

use std::time::{Duration, Instant};

use calloop::timer::{TimeoutAction, Timer};
use smithay::{reexports::wayland_server::protocol::wl_surface::WlSurface, utils::Rectangle};

use crate::{
    render::titlebar::{CONTROLS_WIDTH, Decor, ink},
    state::Dashi,
    wm::WindowId,
};

/// How long a window's drawing rests before its lights' backdrop is read.
const SETTLE: Duration = Duration::from_millis(150);
/// While a window keeps drawing, a read at least this often.
const MOVING: Duration = Duration::from_secs(1);

/// One window's reading: when it changed and when it was last read.
#[derive(Debug, Default)]
pub(crate) struct Watch {
    changed: Option<Instant>,
    read: Option<Instant>,
}

impl Watch {
    /// Whether to read now: the window drew since the last read, and has
    /// rested `SETTLE`, or has kept drawing `MOVING` since the last read.
    fn wants(&self, now: Instant) -> bool {
        let Some(changed) = self.changed else {
            return false;
        };
        let rested = now.saturating_duration_since(changed) >= SETTLE;
        let long = self
            .read
            .is_none_or(|read| now.saturating_duration_since(read) >= MOVING);
        rested || long
    }
}

impl Dashi {
    /// `surface` (a window's root) drew, or its lights moved: read under its lights soon.
    pub(crate) fn lights_backdrop_changed(&mut self, surface: &WlSurface) {
        let Some(entry) = self.windows.by_surface_mut(surface) else {
            return;
        };
        if entry.decor != Decor::Unified || entry.controls_hidden {
            return;
        }
        entry.lights_watch.changed = Some(Instant::now());
        if self.lights_reading {
            return;
        }
        self.lights_reading = true;
        let timer = Timer::from_duration(SETTLE);
        let inserted = self.loop_handle.insert_source(timer, |_, _, state| {
            match state.read_lights_backdrops(Instant::now()) {
                true => TimeoutAction::ToDuration(SETTLE),
                false => {
                    state.lights_reading = false;
                    TimeoutAction::Drop
                }
            }
        });
        if inserted.is_err() {
            self.lights_reading = false;
        }
    }

    /// Read every window whose turn it is; true while any is still waiting.
    fn read_lights_backdrops(&mut self, now: Instant) -> bool {
        let mut waiting = false;
        let due: Vec<WindowId> = self
            .windows
            .entries()
            .filter(|entry| entry.lights_watch.changed.is_some())
            .filter(|entry| {
                let wants = entry.lights_watch.wants(now);
                waiting |= !wants;
                wants
            })
            .map(|entry| entry.id)
            .collect();
        for id in due {
            let ink = self.read_lights_backdrop(id);
            let Some(entry) = self.windows.get_mut(id) else {
                continue;
            };
            entry.lights_watch = Watch {
                changed: None,
                read: Some(now),
            };
            if let Some(ink) = ink
                && entry.lights_ink != Some(ink)
            {
                entry.lights_ink = Some(ink);
                self.wakes.poke();
            }
        }
        waiting
    }

    /// The ink for `id`'s lights over what is under them now; None where they
    /// don't show at full size in their place (another Space, minimized, the
    /// overview), or the screen can't be read.
    fn read_lights_backdrop(&mut self, id: WindowId) -> Option<ink::Ink> {
        if self.overview.is_some() || self.lock.locked {
            return None;
        }
        let entry = self.windows.get(id)?;
        if entry.decor != Decor::Unified || entry.controls_hidden {
            return None;
        }
        let window = entry.window.clone();
        let row = self.chrome_style.row;
        let at = self.space.element_location(&window)? + entry.lights_origin(row);
        let area = Rectangle::new(at, (CONTROLS_WIDTH, row).into());
        let output = self
            .space
            .outputs_for_element(&window)
            .into_iter()
            .find(|output| {
                self.space
                    .output_geometry(output)
                    .is_some_and(|geo| geo.contains_rect(area))
            })?;
        let scale = output.current_scale().fractional_scale();
        let view = crate::render::View {
            area,
            scale: scale.into(),
            output: &output,
            cursor: false,
            only: None,
            decor_scale: Some(self.decor_scale.max(1)),
            without: &[],
            shadow: false,
            // What is under the lights: not a window over them, nor its shadow, mid-opening or not.
            beneath: Some(window.clone()),
        };
        let picture = match crate::backend::capture(self, &view) {
            Ok(picture) => picture,
            Err(error) => {
                tracing::debug!(%error, "reading under a window's lights");
                return None;
            }
        };
        let backdrop = ink::backdrop(&picture.rgba, picture.width, picture.height, scale)?;
        Some(ink::pick(self.chrome_style.dark, backdrop))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_window_is_read_once_it_rests_or_once_a_second_while_it_draws() {
        let start = Instant::now();
        let at = |ms: u64| start + Duration::from_millis(ms);
        let mut watch = Watch::default();
        assert!(!watch.wants(at(0)), "nothing drawn: nothing to read");
        // Drew at 0, never read: read at once (a fresh window hears its ink in a frame or so).
        watch.changed = Some(at(0));
        assert!(watch.wants(at(10)));
        // Read at 10, drawing on: not before it rests 150 ms, or a second has passed.
        watch.read = Some(at(10));
        watch.changed = Some(at(100));
        assert!(!watch.wants(at(200)));
        assert!(watch.wants(at(250)), "rested 150 ms");
        watch.changed = Some(at(1000));
        assert!(!watch.wants(at(1005)));
        assert!(
            watch.wants(at(1010)),
            "drawing for a second since the last read"
        );
    }
}
