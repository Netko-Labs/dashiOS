//! Adding and removing Spaces (`space-add`, `space-remove`); spaces.rs keeps
//! the rest: which Space each window is on, and switching between them. A
//! Space can be added at an index (the shell puts a full-screen window's
//! Desktop beside the one it came from), on a screen's row: the Spaces from
//! there move up one.

use super::{
    spaces::{MAX_SPACES, RowKey},
    windows::WindowId,
};
use crate::{
    ipc::protocol::{Event, SpacesAnswer},
    state::Dashi,
};

impl Dashi {
    /// `space-add {at?, screen?}`: a new Space at the end, or at index `at`,
    /// on `screen`'s row (none: the row of the Space before it); the Spaces
    /// from `at` on move up one (their windows with them, and what shows,
    /// and a slide under way).
    pub(crate) fn add_space(
        &mut self,
        at: Option<usize>,
        screen: Option<String>,
    ) -> Result<SpacesAnswer, String> {
        let count = self.spaces.count();
        if count >= MAX_SPACES {
            return Err(format!("there are already {MAX_SPACES} Spaces"));
        }
        let at = at.unwrap_or(count);
        if at > count {
            return Err(format!("`at` must be 0–{count}"));
        }
        let row: RowKey = screen.or_else(|| {
            let beside = at.checked_sub(1).unwrap_or(at);
            self.spaces.rows.screen(beside).map(str::to_owned)
        });
        let previous = self.current_space();
        let previous = previous + usize::from(previous >= at);
        let ids: Vec<WindowId> = self.windows.ids().collect();
        for id in &ids {
            if let Some(entry) = self.windows.get_mut(*id)
                && entry.space >= at
            {
                entry.space += 1;
                if entry.announced {
                    let space = entry.space;
                    self.ipc.emit(Event::WindowSpace { window: *id, space });
                }
            }
        }
        let shift = |index: &mut usize| *index += usize::from(*index >= at);
        for slide in &mut self.spaces.slides {
            shift(&mut slide.from);
            shift(&mut slide.to);
        }
        self.spaces.quiet.iter_mut().for_each(shift);
        self.spaces.rows.insert(at, row);
        // A new row (a screen's first Space) shows it.
        self.restage();
        self.emit_space(previous, Some(at));
        Ok(SpacesAnswer {
            space: Some(at),
            ..self.spaces_answer()
        })
    }

    /// `space-remove {space}`: its windows go to the Space on its left in its
    /// row (the first's to the second), and the Spaces after it move down
    /// one. Shown, it gives way to the Space that takes its windows first.
    pub(crate) fn remove_space(&mut self, space: usize) -> Result<SpacesAnswer, String> {
        if space >= self.spaces.count() {
            return Err(format!("no Space {space}"));
        }
        let row = self.spaces.rows.row_of(space).cloned().unwrap_or_default();
        let siblings = self.spaces.rows.row(&row);
        let place = siblings.iter().position(|s| *s == space).unwrap_or(0);
        let Some(into) = place
            .checked_sub(1)
            .or(Some(1))
            .and_then(|at| siblings.get(at).copied())
        else {
            return Err("the last Space of a screen stays".into());
        };
        let previous = self.current_space();
        if self.spaces.shows(space) {
            self.spaces.slides.retain(|slide| slide.from != space);
            self.switch_space_now(into);
        }
        // A slide to or from the Space that goes ends where the screen is (finishing it would show a
        // Space that is not there); one between Spaces after it follows the renumbering.
        self.spaces
            .slides
            .retain(|slide| slide.to != space && slide.from != space);
        for slide in &mut self.spaces.slides {
            slide.to -= usize::from(slide.to > space);
            slide.from -= usize::from(slide.from > space);
        }
        for id in self.windows_on(space) {
            self.rehome(id, into);
        }
        // Renumber: the Spaces after it move down one, and so does what is shown.
        let ids: Vec<WindowId> = self.windows.ids().collect();
        for id in &ids {
            if let Some(entry) = self.windows.get_mut(*id)
                && entry.space > space
            {
                entry.space -= 1;
                if entry.announced {
                    let space = entry.space;
                    self.ipc.emit(Event::WindowSpace { window: *id, space });
                }
            }
        }
        self.spaces.quiet.retain(|q| *q != space);
        for q in &mut self.spaces.quiet {
            *q -= usize::from(*q > space);
        }
        self.spaces.rows.remove(space);
        let into = into - usize::from(into > space);
        self.emit_space(previous - usize::from(previous > space), Some(into));
        Ok(self.spaces_answer())
    }
}
