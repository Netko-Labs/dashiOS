//! `space-layout`: every Space laid out again at once, each on a screen or on
//! the shared row, made of the old Spaces it takes its windows from. The
//! shell's switch "Each screen has its own Desktops" splits the shared row by
//! screen and joins the rows back with it (packages/shell/src/spaces/lib/
//! layout.ts); one request, so nothing shows half done (decisions.md D1641).

use smithay::utils::{Logical, Point};

use super::{MAX_SPACES, RowKey};
use crate::{
    ipc::protocol::{Event, SpacesAnswer},
    state::Dashi,
    wm::windows::WindowId,
};

/// One Space of the new layout: the old Spaces whose windows it takes, and its screen.
#[derive(Debug, Clone)]
pub(crate) struct NewSpace {
    pub from: Vec<usize>,
    pub screen: RowKey,
}

impl Dashi {
    pub(crate) fn lay_out_spaces(&mut self, spaces: Vec<NewSpace>) -> Result<SpacesAnswer, String> {
        let count = self.spaces.count();
        if spaces.is_empty() || spaces.len() > MAX_SPACES {
            return Err(format!("`spaces` must hold 1 to {MAX_SPACES}"));
        }
        if let Some(old) = (0..count).find(|old| !spaces.iter().any(|s| s.from.contains(old))) {
            return Err(format!("Space {old} goes nowhere"));
        }
        if let Some(bad) = spaces
            .iter()
            .flat_map(|s| &s.from)
            .find(|old| **old >= count)
        {
            return Err(format!("no Space {bad}"));
        }
        let previous = self.current_space();
        // Where each old Space goes for a window on `screen`: the new one on that screen, else the first.
        let pick = |old: usize, screen: Option<&str>| {
            let takes = |s: &&NewSpace| s.from.contains(&old);
            spaces
                .iter()
                .position(|s| takes(&s) && s.screen.as_deref() == screen && screen.is_some())
                .or_else(|| spaces.iter().position(|s| takes(&s)))
                .unwrap_or_default()
        };
        // The pointer's screen's last: joined into one row, that one shows.
        let mut shown: Vec<usize> = (0..count).filter(|old| self.spaces.shows(*old)).collect();
        shown.sort_by_key(|old| *old == previous);
        let wanted: Vec<usize> = shown
            .into_iter()
            .flat_map(|old| {
                let row = self.spaces.rows.row_of(old).cloned().flatten();
                let wanted = pick(old, row.as_deref());
                // The shared row showing: each screen of the split shows its part of it.
                let mut all = vec![wanted];
                if row.is_none() {
                    all.extend(spaces.iter().enumerate().filter_map(|(at, s)| {
                        (s.from.contains(&old) && s.screen.is_some()).then_some(at)
                    }));
                }
                all
            })
            .collect();
        let moves: Vec<(WindowId, usize)> = self
            .windows
            .ids()
            .filter_map(|id| {
                let entry = self.windows.get(id)?;
                let screen = self.screen_of_window(id);
                Some((id, pick(entry.space, screen.as_deref())))
            })
            .collect();
        self.spaces.slides.clear();
        let quiet = std::mem::take(&mut self.spaces.quiet);
        self.spaces.quiet = quiet.into_iter().map(|q| pick(q, None)).collect();
        for (id, space) in moves {
            let Some(entry) = self.windows.get_mut(id) else {
                continue;
            };
            if entry.space != space {
                entry.space = space;
                if entry.announced {
                    self.ipc.emit(Event::window_space(id, space));
                }
            }
        }
        let screens = spaces.into_iter().map(|s| s.screen).collect();
        self.spaces.rows.replace(screens, wanted);
        self.restage();
        self.emit_space(previous, None);
        Ok(self.spaces_answer())
    }

    /// The screen window `id` is on (by its middle), shown or waiting.
    fn screen_of_window(&self, id: WindowId) -> Option<String> {
        let entry = self.windows.get(id)?;
        let size = entry.window.geometry().size;
        let at: Point<i32, Logical> = self
            .space
            .element_location(&entry.window)
            .or(entry.away_at)?;
        let middle = (at + Point::from((size.w / 2, size.h / 2))).to_f64();
        self.space
            .output_under(middle)
            .next()
            .map(|output| output.name())
    }
}
