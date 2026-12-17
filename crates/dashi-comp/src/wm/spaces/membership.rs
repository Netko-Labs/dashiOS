//! Which Space a window belongs to, and putting it on or off the screen with its Space.

use smithay::utils::{Logical, Point, Rectangle};

use crate::wm::windows::{Shown, WindowId};
use crate::{ipc::protocol::Event, state::Dashi};

impl Dashi {
    /// `space-move {window, space}`. To a Space of another screen's row, the window goes to
    /// that screen, at the same place from its top left (as far as it fits).
    pub(crate) fn move_to_space(&mut self, id: WindowId, space: usize) -> Result<(), String> {
        if space >= self.spaces.count() {
            return Err(format!("no Space {space}"));
        }
        let entry = self
            .windows
            .get(id)
            .filter(|e| e.announced)
            .ok_or_else(|| format!("no window {id}"))?;
        if entry.space == space {
            return Ok(());
        }
        let was_focused = self.is_focused(&entry.window);
        let screens = self.screen_change(entry.space, space);
        // An agent's pointer in a window off screen leaves it: the window may come on screen.
        self.away_pointer_leave();
        self.space_unmap(id);
        if let Some(entry) = self.windows.get_mut(id) {
            entry.space = space;
            if let (Some((a, b)), Some(at)) = (screens, entry.away_at.as_mut()) {
                // The same place from the new screen's top left, as far as it fits.
                let x = (at.x - a.loc.x).clamp(0, (b.size.w - 64).max(0));
                let y = (at.y - a.loc.y).clamp(0, (b.size.h - 64).max(0));
                *at = b.loc + Point::from((x, y));
            }
        }
        // Put on a Space, it is in front there.
        self.windows.rank_front(id);
        self.space_map(id);
        if was_focused && !self.spaces.shows(space) {
            self.focus_topmost();
        }
        self.ipc.emit(Event::WindowSpace { window: id, space });
        Ok(())
    }

    /// Window `id` to Space `space` however it stands (announced or not yet).
    pub(crate) fn rehome(&mut self, id: WindowId, space: usize) {
        if self.move_to_space(id, space).is_err()
            && let Some(entry) = self.windows.get_mut(id)
        {
            // Not announced yet: it just belongs there.
            entry.space = space;
        }
    }

    /// The screens of Space `from`'s row and Space `to`'s, when they differ.
    fn screen_change(
        &self,
        from: usize,
        to: usize,
    ) -> Option<(Rectangle<i32, Logical>, Rectangle<i32, Logical>)> {
        let rows = &self.spaces.rows;
        let (Some(Some(a)), Some(Some(b))) = (rows.row_of(from), rows.row_of(to)) else {
            return None;
        };
        if a == b {
            return None;
        }
        Some((self.output_frame(a)?, self.output_frame(b)?))
    }

    /// A window activated on another Space: switch there, or bring it here (`follow`).
    pub(crate) fn reach_space_of(&mut self, id: WindowId) {
        let Some(space) = self.windows.get(id).map(|e| e.space) else {
            return;
        };
        if self.spaces.shows(space) {
            return;
        }
        if self.spaces.follow {
            let from = self
                .spaces
                .rows
                .row_of(space)
                .and_then(|row| self.spaces.rows.shown_in(row));
            self.spaces.slides.retain(|slide| Some(slide.from) != from);
            self.switch_space_now(space);
        } else {
            let here = self.current_space();
            let _ = self.move_to_space(id, here);
        }
    }

    /// A window held in a move grab goes to `target` with the switch, and
    /// stays on screen under the pointer (wm/grabs/move_grab.rs).
    pub(super) fn carry_held(&mut self, target: usize) {
        for id in [self.held, self.carried].into_iter().flatten() {
            let Some(entry) = self.windows.get_mut(id) else {
                continue;
            };
            if entry.space == target || entry.shown != Shown::Normal {
                continue;
            }
            entry.space = target;
            self.ipc.emit(Event::window_space(id, target));
        }
    }

    /// Off screen, remembering where (a window on a Space that is not shown).
    pub(super) fn space_unmap(&mut self, id: WindowId) {
        if self
            .windows
            .get(id)
            .is_some_and(|e| self.spaces.shows(e.space))
        {
            self.park(id);
        }
    }

    /// On screen where it was, if it belongs on a Space that shows.
    pub(super) fn space_map(&mut self, id: WindowId) {
        if self
            .windows
            .get(id)
            .is_some_and(|e| self.spaces.shows(e.space))
        {
            self.unpark(id);
        }
    }

    /// Off screen, waiting where it was.
    pub(super) fn park(&mut self, id: WindowId) {
        let Some(entry) = self.windows.get(id) else {
            return;
        };
        if entry.shown != Shown::Normal || !entry.placed {
            return;
        }
        let window = entry.window.clone();
        let Some(at) = self.space.element_location(&window) else {
            return;
        };
        if let Some(entry) = self.windows.get_mut(id) {
            entry.away_at = Some(at);
        }
        self.windows.rank_front(id);
        self.space.unmap_elem(&window);
    }

    /// Back on screen where it waited.
    pub(super) fn unpark(&mut self, id: WindowId) {
        let Some(entry) = self.windows.get(id) else {
            return;
        };
        if entry.shown != Shown::Normal || !entry.placed {
            return;
        }
        // Carried across: it never left the screen.
        if self.space.element_location(&entry.window).is_some() {
            return;
        }
        let (window, at) = (entry.window.clone(), entry.away_at);
        if let Some(at) = at {
            crate::wm::actions::x11_follow(&window, at);
            self.space.map_element(window, at, false);
        }
    }
}
