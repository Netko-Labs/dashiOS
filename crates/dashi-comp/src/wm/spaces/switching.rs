//! Switching a row to another Space: at once, sliding, or held part of the way by a swipe; the
//! other rows (other screens' own) stay as they are (decisions.md D1640).

use super::Slide;
use crate::{
    ipc::protocol::SpacesAnswer,
    state::Dashi,
    wm::windows::{Shown, WindowId},
};

impl Dashi {
    /// `space-switch {space, progress?, carry?}`: hold part of the way (a
    /// swipe), or go there, carrying window `carry` along if asked.
    pub(crate) fn switch_space(
        &mut self,
        target: usize,
        progress: Option<f64>,
        carry: Option<WindowId>,
    ) -> Result<SpacesAnswer, String> {
        if target >= self.spaces.count() {
            return Err(format!("no Space {target}"));
        }
        let row = self.spaces.rows.row_of(target).cloned().unwrap_or_default();
        let from = self.spaces.rows.shown_in(&row).unwrap_or(target);
        if let Some(id) = carry {
            let shown = self
                .windows
                .get(id)
                .is_some_and(|e| e.announced && e.placed && e.shown == Shown::Normal);
            if !shown || !self.on_current_space(id) {
                return Err(format!("window {id} is not on the Space that shows"));
            }
            if progress.is_some() {
                return Err("`carry` goes with a whole switch, not `progress`".into());
            }
            self.carried = (target != from).then_some(id);
        }
        self.wake_row(&row);
        match progress {
            Some(at) => {
                let at = at.clamp(0.0, 1.0);
                self.spaces.slides.retain(|s| s.from != from);
                if target != from {
                    self.spaces.slides.push(Slide {
                        from,
                        to: target,
                        at,
                    });
                }
            }
            None => self.animate_to(target),
        }
        Ok(self.spaces_answer())
    }

    /// Show Space `target` now: its windows come on screen, the others of its row leave.
    pub(crate) fn switch_space_now(&mut self, target: usize) {
        if self.spaces.shows(target) || target >= self.spaces.count() {
            return;
        }
        let row = self.spaces.rows.row_of(target).cloned().unwrap_or_default();
        let previous = self.spaces.rows.shown_in(&row).unwrap_or(target);
        // An agent's pointer in a window off screen leaves it: the windows change places.
        self.away_pointer_leave();
        self.carry_held(target);
        let focused_leaves = self.windows_on(previous).into_iter().any(|id| {
            self.windows
                .get(id)
                .is_some_and(|e| self.is_focused(&e.window))
        });
        // Off the screen back to front, so each waits with its place in the stack.
        let leaving: Vec<WindowId> = self
            .space
            .elements()
            .filter_map(|window| self.windows.by_window(window).map(|entry| entry.id))
            .filter(|id| self.windows.get(*id).is_some_and(|e| e.space == previous))
            .collect();
        for id in &leaving {
            self.space_unmap(*id);
        }
        self.spaces.rows.show(target);
        // Back on it back to front, each mapped over the ones before.
        let arriving: Vec<WindowId> = self
            .windows
            .waiting_on(target)
            .iter()
            .map(|entry| entry.id)
            .collect();
        for id in &arriving {
            self.space_map(*id);
        }
        // A window carried across stays in front, with the keyboard; the
        // Space's own windows were mapped over it.
        let carried = self
            .held
            .or(self.carried.take())
            .filter(|id| self.on_current_space(*id) && self.focus_window(*id).is_ok());
        if carried.is_none() {
            self.focus_top_of(target, focused_leaves);
        }
        self.emit_space(previous, Some(target));
    }

    /// The keyboard after a switch to `space`: its top window, else (when the window that had
    /// it left) the top window still on screen. Another screen's window keeps it otherwise.
    fn focus_top_of(&mut self, space: usize, focused_left: bool) {
        let top = self
            .space
            .elements()
            .rev()
            .find(|window| {
                self.windows
                    .by_window(window)
                    .is_some_and(|e| e.space == space)
            })
            .cloned();
        match top {
            Some(window) if !self.lock.locked => {
                let surface = crate::wm::windows::toplevel_surface(&window);
                self.space.raise_element(&window, true);
                self.set_keyboard_focus(surface, smithay::utils::SERIAL_COUNTER.next_serial());
                self.configure_all();
            }
            _ if focused_left || !self.spaces.rows.per_screen() => self.focus_topmost(),
            _ => {}
        }
    }
}
