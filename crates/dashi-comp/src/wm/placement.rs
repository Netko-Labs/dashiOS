//! Where a new window goes is the shell's decision (`window-placing`, answered
//! with `place`; src/arrange.ts). A window waits, unmapped, until the shell
//! answers; with no shell listening, or no answer in time, it cascades inside
//! the usable area of the screen under the pointer.

use crate::ipc::protocol::{Event, Placing, Position};
use std::time::Duration;

use smithay::{
    backend::renderer::utils::with_renderer_surface_state,
    desktop::layer_map_for_output,
    reexports::{
        calloop::timer::{TimeoutAction, Timer},
        wayland_server::protocol::wl_surface::WlSurface,
    },
    utils::{Logical, Point, Rectangle, SERIAL_COUNTER},
};

use super::windows::{WindowId, describe, names, toplevel_surface};
use crate::state::Dashi;

/// How long a new window waits for the shell before it is placed anyway.
const PLACING_WAIT: Duration = Duration::from_millis(300);
/// Each fallback window steps this far from the last, wrapping after eight.
const CASCADE: i32 = 32;

impl Dashi {
    /// On a toplevel's commit: once it has drawn, ask the shell where it goes.
    pub(crate) fn place_when_drawn(&mut self, surface: &WlSurface) {
        let drawn =
            with_renderer_surface_state(surface, |state| state.buffer().is_some()).unwrap_or(false);
        let Some(entry) = self.windows.by_surface(surface) else {
            return;
        };
        if entry.placed || entry.placing || !drawn {
            return;
        }
        let id = entry.id;
        self.start_placing(id);
    }

    /// Ask the shell where window `id` goes.
    pub(crate) fn start_placing(&mut self, id: WindowId) {
        self.x11_note_fullscreen(id);
        let listening = self.ipc.has_subscribers();
        let Some(entry) = self.windows.get_mut(id) else {
            return;
        };
        if entry.placed || entry.placing {
            return;
        }
        if !listening {
            return self.place_fallback(id);
        }
        entry.placing = true;
        let fullscreen = entry.wants_fullscreen;
        let window = entry.window.clone();
        let (app_id, title) = names(&window);
        let asked = window
            .x11_surface()
            .map(|x11| x11.geometry().loc)
            .filter(|at| at.x != 0 || at.y != 0);
        let mut size = window.geometry().size;
        size.h += super::geometry::bar_of(self, &window);
        let parent = super::windows::parent_of(self, &window);
        let pid = self
            .windows
            .get(id)
            .and_then(|entry| super::windows::pid_of(entry, self));
        self.ipc.emit(Event::WindowPlacing {
            window: Placing {
                id,
                app_id,
                title,
                width: size.w,
                height: size.h,
                position: asked.map(|at| Position { x: at.x, y: at.y }),
                parent,
                pid,
                fullscreen,
            },
        });
        let waited = self.loop_handle.insert_source(
            Timer::from_duration(PLACING_WAIT),
            move |_, _, state| {
                if state.windows.get(id).is_some_and(|entry| !entry.placed) {
                    tracing::debug!(id, "the shell did not place the window in time");
                    state.place_fallback(id);
                }
                TimeoutAction::Drop
            },
        );
        if waited.is_err() {
            self.place_fallback(id);
        }
    }

    /// The shell's answer to `window-placing`: at `at`, on Space `space`
    /// (the one that shows when none is said). On another Space it waits
    /// there, off screen, until that Space shows.
    pub(crate) fn place_window(
        &mut self,
        id: WindowId,
        at: Point<i32, Logical>,
        space: Option<usize>,
    ) -> Result<(), String> {
        if space.is_some_and(|space| space >= self.spaces.count()) {
            return Err(format!("no Space {}", space.unwrap_or_default()));
        }
        let entry = self
            .windows
            .get(id)
            .ok_or_else(|| format!("no window {id}"))?;
        if entry.placed {
            // Already on screen (placed by the fallback): a move, then.
            let window = entry.window.clone();
            let activate = self.is_focused(&window);
            self.map_frame_at(&window, at, activate);
            if let Some(space) = space {
                self.move_to_space(id, space)?;
            }
            return Ok(());
        }
        self.finish_placing(id, at, space);
        Ok(())
    }

    fn place_fallback(&mut self, id: WindowId) {
        let Some(entry) = self.windows.get(id) else {
            return;
        };
        let window = entry.window.clone();
        let mut size = window.geometry().size;
        size.h += super::geometry::bar_of(self, &window);
        let area = self
            .usable_under_pointer()
            .unwrap_or_else(|| Rectangle::from_size((1280, 800).into()));
        let step = CASCADE * (self.windows.len().saturating_sub(1) % 8) as i32;
        let x = area.loc.x + ((area.size.w - size.w) / 2).max(0) + step;
        let y = area.loc.y + ((area.size.h - size.h) / 4).max(0) + step;
        self.finish_placing(id, (x, y).into(), None);
    }

    fn finish_placing(&mut self, id: WindowId, at: Point<i32, Logical>, space: Option<usize>) {
        // None said: the Space that shows on the screen it opens on.
        let space = space.unwrap_or_else(|| self.space_shown_at(at));
        let Some(entry) = self.windows.get_mut(id) else {
            return;
        };
        entry.placed = true;
        entry.placing = false;
        entry.space = space;
        let window = entry.window.clone();
        // New windows come in front with the keyboard, except while locked:
        // the keyboard is the lock screen's (session/lock.rs).
        let locked = self.lock.locked;
        if self.spaces.shows(space) {
            self.map_frame_at(&window, at, !locked);
        } else {
            // Waiting on its Space, where the slide there draws it.
            let bar = super::geometry::bar_of(self, &window);
            if let Some(entry) = self.windows.get_mut(id) {
                entry.away_at = Some((at.x, at.y + bar).into());
            }
            // New, so in front there; and it hears frames a while, to draw its first ones off screen.
            self.windows.rank_front(id);
            self.agent.away.wake(id, std::time::Instant::now());
        }
        if let Some(x11) = window.x11_surface() {
            // Its own area, below the title bar Dashi draws: X11 places its menus from it.
            let bar = super::geometry::bar_of(self, &window);
            let size = window.geometry().size;
            let _ = x11.configure(Rectangle::new((at.x, at.y + bar).into(), size));
        }
        if self.spaces.shows(space)
            && let Some(surface) = toplevel_surface(&window)
        {
            self.set_keyboard_focus(Some(surface), SERIAL_COUNTER.next_serial());
        }
        self.configure_all();
        if let Some(entry) = self.windows.get_mut(id) {
            entry.announced = true;
        }
        if let Some(entry) = self.windows.get(id) {
            let window = describe(entry, self);
            self.ipc.emit(Event::WindowOpened { window });
            self.foreign_opened(id);
        }
        self.x11_tell_fullscreen(id);
    }

    /// The area the menu bar and Dock leave free on the screen under the pointer (global logical).
    pub(crate) fn usable_under_pointer(&self) -> Option<Rectangle<i32, Logical>> {
        let pointer = self.seat.get_pointer()?.current_location().to_i32_round();
        self.usable_at(pointer)
    }

    /// The area the menu bar and Dock leave free on the screen holding `point`
    /// (else the first screen), in global logical coordinates.
    pub(crate) fn usable_at(&self, point: Point<i32, Logical>) -> Option<Rectangle<i32, Logical>> {
        let output = self
            .space
            .outputs()
            .find(|output| {
                self.space
                    .output_geometry(output)
                    .is_some_and(|g| g.contains(point))
            })
            .or_else(|| self.space.outputs().next())?;
        let origin = self.space.output_geometry(output)?.loc;
        let mut zone = layer_map_for_output(output).non_exclusive_zone();
        zone.loc += origin;
        Some(zone)
    }
}
