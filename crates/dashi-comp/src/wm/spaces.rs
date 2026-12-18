//! Spaces: every window belongs to one; only the windows of a Space that shows
//! are on screen. Each Space has a screen or none (rows.rs): with none, one row
//! that every screen shows, as an older shell knows it; with a screen, that
//! screen's own row, so each screen switches alone (decisions.md D1640). The
//! shell decides how many there are, on which screen, when to switch, and where
//! windows go (packages/shell/src/spaces/); the compositor keeps each window's
//! Space and slides a row, following a swipe (`space-switch {progress}`).

mod layout;
mod membership;
mod rows;
mod screens;
mod slide;
mod switching;

pub(crate) use layout::NewSpace;
pub(crate) use rows::{RowKey, Rows};

use super::windows::WindowId;
use crate::ipc::protocol::{Event, SpaceRow, SpacesAnswer};
use crate::state::Dashi;

/// Every screen's Spaces together (the shell keeps each screen to 16).
pub(crate) const MAX_SPACES: usize = 64;

pub(crate) struct Spaces {
    pub rows: Rows,
    /// Activating a window on another Space switches there (else the window comes here).
    pub follow: bool,
    /// Switches in progress, one a row at most: the windows of `from` and `to` drawn `at` (0–1) of the way.
    pub slides: Vec<Slide>,
    /// Spaces where a window's own activation switches nothing (`spaces {quiet}`: an agent at
    /// work there, and the person's screen is not to move for it). The shell says which.
    pub quiet: Vec<usize>,
    /// Every screen seen, by name, with its identity (screens.rs): one back on another connector keeps its row.
    pub known: Vec<(String, String)>,
}

#[derive(Debug, Clone, Copy)]
pub(crate) struct Slide {
    pub from: usize,
    pub to: usize,
    pub at: f64,
}

impl Default for Spaces {
    fn default() -> Self {
        Self {
            rows: Rows::new(1),
            follow: true,
            slides: Vec::new(),
            quiet: Vec::new(),
            known: Vec::new(),
        }
    }
}

impl Spaces {
    pub(crate) fn count(&self) -> usize {
        self.rows.count()
    }

    pub(crate) fn shows(&self, space: usize) -> bool {
        self.rows.shows(space)
    }

    /// The slide under way in Space `space`'s row.
    pub(crate) fn slide_of(&self, space: usize) -> Option<Slide> {
        let row = self.rows.row_of(space)?;
        self.slides
            .iter()
            .copied()
            .find(|slide| self.rows.row_of(slide.from) == Some(row))
    }

    /// The slides screen `output` shows: its own row's, or the shared row's.
    pub(crate) fn slides_on(&self, output: &str) -> Vec<Slide> {
        let Some(row) = self.rows.row_on(output) else {
            return Vec::new();
        };
        self.slides
            .iter()
            .copied()
            .filter(|slide| self.rows.row_of(slide.from) == Some(&row))
            .collect()
    }

    /// Whether Space `space`'s row is drawn sliding on screen `output`: the shared row on
    /// every screen, a screen's own on it alone.
    pub(crate) fn slides_here(&self, space: usize, output: &str) -> bool {
        match self.rows.row_of(space) {
            Some(Some(screen)) => screen == output,
            _ => true,
        }
    }

    pub(crate) fn sliding(&self) -> bool {
        !self.slides.is_empty()
    }

    /// The rows as the IPC says them.
    pub(crate) fn described(&self) -> Vec<SpaceRow> {
        self.rows
            .keys()
            .into_iter()
            .map(|key| SpaceRow {
                current: self.rows.shown_in(&key).unwrap_or_default(),
                spaces: self.rows.row(&key),
                screen: key,
            })
            .collect()
    }
}

impl Dashi {
    /// Window `id` goes along when the Space changes: held in a move grab, or carried (`space-switch {carry}`).
    pub(crate) fn goes_along(&self, id: WindowId) -> bool {
        self.held == Some(id) || self.carried == Some(id)
    }

    /// Whether window `id` asking to be activated may bring its Space on screen: not from a
    /// quiet Space that does not show.
    pub(crate) fn activation_may_switch(&self, id: WindowId) -> bool {
        self.windows.get(id).is_none_or(|entry| {
            self.spaces.shows(entry.space) || !self.spaces.quiet.contains(&entry.space)
        })
    }

    /// Whether a window is on a Space that shows.
    pub(crate) fn on_current_space(&self, id: WindowId) -> bool {
        self.windows
            .get(id)
            .is_some_and(|e| self.spaces.shows(e.space))
    }

    /// The Space the screen the pointer is on shows: "the" current one, to whoever asks without a screen.
    pub(crate) fn current_space(&self) -> usize {
        self.pointer_output_name()
            .and_then(|name| self.spaces.rows.shown_on(&name))
            .or_else(|| {
                self.spaces
                    .rows
                    .shown_in(&self.spaces.rows.keys().first()?.clone())
            })
            .unwrap_or_default()
    }

    pub(crate) fn spaces_answer(&self) -> SpacesAnswer {
        SpacesAnswer::new(
            self.spaces.count(),
            self.current_space(),
            self.spaces.described(),
        )
    }

    /// `spaces {count?, follow?}`.
    pub(crate) fn configure_spaces(
        &mut self,
        count: Option<usize>,
        follow: Option<bool>,
    ) -> Result<SpacesAnswer, String> {
        if let Some(follow) = follow {
            self.spaces.follow = follow;
        }
        if let Some(count) = count {
            if !(1..=MAX_SPACES).contains(&count) {
                return Err(format!("`count` must be 1–{MAX_SPACES}"));
            }
            let previous = self.current_space();
            let last = self.spaces.rows.screen(self.spaces.count() - 1);
            let last: RowKey = last.map(str::to_owned);
            while self.spaces.count() < count {
                let at = self.spaces.count();
                self.spaces.rows.insert(at, last.clone());
            }
            // Spaces that go away give their windows to the last one left.
            while self.spaces.count() > count {
                let space = self.spaces.count() - 1;
                for id in self.windows_on(space) {
                    self.rehome(id, count - 1);
                }
                self.spaces.slides.clear();
                self.spaces.rows.remove(space);
            }
            self.restage();
            self.emit_space(previous, None);
        }
        Ok(self.spaces_answer())
    }

    /// The windows on Space `space` (on screen or waiting there).
    pub(crate) fn windows_on(&self, space: usize) -> Vec<WindowId> {
        self.windows
            .ids()
            .filter(|id| self.windows.get(*id).is_some_and(|e| e.space == space))
            .collect()
    }

    /// `space` after a change of Spaces: `current` is what the pointer's screen shows, `space`
    /// names a Space whose row changed (its screen goes in the event).
    pub(super) fn emit_space(&mut self, previous: usize, space: Option<usize>) {
        let count = self.spaces.count();
        let screen = space
            .and_then(|s| self.spaces.rows.row_of(s).cloned())
            .flatten();
        let current = self.current_space();
        let rows = self.spaces.described();
        let event = Event::space(current, previous.min(count - 1), count, rows, screen);
        self.ipc.emit(event);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_screens_own_row_slides_on_it_alone() {
        let mut spaces = Spaces::default();
        spaces.rows.set_present(vec!["A".into(), "B".into()]);
        spaces.rows.replace(
            vec![Some("A".into()), Some("A".into()), Some("B".into())],
            vec![0, 2],
        );
        spaces.slides.push(Slide {
            from: 0,
            to: 1,
            at: 0.5,
        });
        assert_eq!(spaces.slides_on("A").len(), 1);
        assert!(
            spaces.slides_on("B").is_empty(),
            "the other screen does not slide"
        );
        assert!(spaces.slides_here(0, "A") && !spaces.slides_here(0, "B"));
        assert!(spaces.slide_of(2).is_none());
        // The shared row slides on every screen, as before.
        let mut shared = Spaces::default();
        shared.rows.insert(1, None);
        shared.slides.push(Slide {
            from: 0,
            to: 1,
            at: 0.5,
        });
        assert!(shared.slides_here(1, "A") && shared.slides_here(1, "B"));
        assert_eq!(shared.slides_on("B").len(), 1);
    }
}
