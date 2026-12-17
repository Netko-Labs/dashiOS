//! Which screen each Space is on and which Space each screen shows, as plain
//! data (decisions.md D1640). A Space has a screen (an output's name) or none:
//! the Spaces with none are the row every screen shares (one row, today's way,
//! and the only one an older shell knows); the Spaces of one screen are its own
//! row. Each row shows one Space. A screen that went lends its row to the
//! first screen left until it is back, so its Spaces stay together and go
//! home with it. Pure, so the rules are tested without a compositor.

/// One row's key: the screen whose row it is, or None for the shared row.
pub(crate) type RowKey = Option<String>;

#[derive(Debug, Default, Clone)]
pub(crate) struct Rows {
    /// Per Space, the screen it is on (None: the shared row).
    screens: Vec<RowKey>,
    /// Spaces asked to show, oldest first: the newest in a row shows there. A row of a screen
    /// that went keeps its own here, so it shows again when the screen comes back.
    wanted: Vec<usize>,
    /// The screens there are, in order; the first takes in the rows of screens that went.
    present: Vec<String>,
    /// Derived: each Space's row as things stand, and whether it shows.
    rows: Vec<RowKey>,
    showing: Vec<bool>,
}

impl Rows {
    pub(crate) fn new(count: usize) -> Self {
        let mut rows = Self {
            screens: vec![None; count],
            wanted: vec![0],
            ..Self::default()
        };
        rows.recompute();
        rows
    }

    pub(crate) fn count(&self) -> usize {
        self.screens.len()
    }

    /// Whether Space `space` shows on its screen (or on every screen, in the shared row).
    pub(crate) fn shows(&self, space: usize) -> bool {
        self.showing.get(space).copied().unwrap_or(false)
    }

    /// Whether any Space has a screen of its own: each screen has its own Desktops.
    pub(crate) fn per_screen(&self) -> bool {
        self.screens.iter().any(Option::is_some)
    }

    /// Space `space`'s screen as it was given (it may have gone).
    pub(crate) fn screen(&self, space: usize) -> Option<&str> {
        self.screens.get(space).and_then(|s| s.as_deref())
    }

    /// The row Space `space` is in now.
    pub(crate) fn row_of(&self, space: usize) -> Option<&RowKey> {
        self.rows.get(space)
    }

    /// The Spaces of row `key`, in order.
    pub(crate) fn row(&self, key: &RowKey) -> Vec<usize> {
        (0..self.count())
            .filter(|s| self.rows[*s] == *key)
            .collect()
    }

    /// The rows, in the order of their first Space.
    pub(crate) fn keys(&self) -> Vec<RowKey> {
        let mut keys: Vec<RowKey> = Vec::new();
        for key in &self.rows {
            if !keys.contains(key) {
                keys.push(key.clone());
            }
        }
        keys
    }

    /// The Space row `key` shows.
    pub(crate) fn shown_in(&self, key: &RowKey) -> Option<usize> {
        (0..self.count()).find(|s| self.rows[*s] == *key && self.showing[*s])
    }

    /// The row screen `output` shows: its own, else the shared one.
    pub(crate) fn row_on(&self, output: &str) -> Option<RowKey> {
        let own = Some(output.to_owned());
        if self.rows.contains(&own) {
            Some(own)
        } else {
            self.rows.contains(&None).then_some(None)
        }
    }

    /// The Space screen `output` shows.
    pub(crate) fn shown_on(&self, output: &str) -> Option<usize> {
        self.shown_in(&self.row_on(output)?)
    }

    /// Whether the screens there are are the ones known.
    pub(crate) fn unchanged(&self, present: &[String]) -> bool {
        self.present == present
    }

    /// The screens there are now (in order); the rows follow.
    pub(crate) fn set_present(&mut self, present: Vec<String>) -> bool {
        if self.present == present {
            return false;
        }
        self.present = present;
        self.recompute();
        // A row back on its own screen, or the first's grown: its own Space stays the one shown.
        let natives: Vec<usize> = self
            .wanted
            .iter()
            .copied()
            .filter(|w| self.screens[*w] == self.rows[*w])
            .collect();
        self.wanted.retain(|w| !natives.contains(w));
        self.wanted.extend(natives);
        self.recompute();
        true
    }

    /// Screen `from` is back as `to` (the same monitor on another connector): its Spaces are `to`'s.
    pub(crate) fn rename(&mut self, from: &str, to: &str) {
        if from == to || self.screens.iter().any(|s| s.as_deref() == Some(to)) {
            return;
        }
        for screen in &mut self.screens {
            if screen.as_deref() == Some(from) {
                *screen = Some(to.to_owned());
            }
        }
        self.recompute();
    }

    /// Show `target` in its row (what it replaces is forgotten; a row lent by a screen that went
    /// keeps that screen's own).
    pub(crate) fn show(&mut self, target: usize) {
        let Some(row) = self.rows.get(target).cloned() else {
            return;
        };
        self.wanted
            .retain(|w| *w != target && !(self.rows[*w] == row && self.screens[*w] == row));
        self.wanted.push(target);
        self.recompute();
    }

    /// A new Space at `at` on `screen`: the ones from there move up one.
    pub(crate) fn insert(&mut self, at: usize, screen: RowKey) {
        self.screens.insert(at, screen);
        for w in &mut self.wanted {
            *w += usize::from(*w >= at);
        }
        self.recompute();
    }

    /// Space `space` goes (its windows went elsewhere first): the ones after it move down one.
    pub(crate) fn remove(&mut self, space: usize) {
        if space >= self.count() || self.count() <= 1 {
            return;
        }
        self.screens.remove(space);
        self.wanted.retain(|w| *w != space);
        for w in &mut self.wanted {
            *w -= usize::from(*w > space);
        }
        self.recompute();
    }

    /// Every Space's screen at once (`space-layout`), and which show.
    pub(crate) fn replace(&mut self, screens: Vec<RowKey>, wanted: Vec<usize>) {
        self.screens = screens;
        self.wanted = wanted.into_iter().filter(|w| *w < self.count()).collect();
        self.recompute();
    }

    /// The row of a screen that is not there is the first screen's.
    fn effective(&self, screen: &RowKey) -> RowKey {
        match screen {
            Some(name) if !self.present.contains(name) => {
                self.present.first().cloned().or_else(|| Some(name.clone()))
            }
            other => other.clone(),
        }
    }

    fn recompute(&mut self) {
        self.rows = self.screens.iter().map(|s| self.effective(s)).collect();
        let count = self.count();
        self.wanted.retain(|w| *w < count);
        self.wanted.dedup();
        self.showing = vec![false; count];
        for key in self.keys() {
            let shown = self
                .wanted
                .iter()
                .rev()
                .copied()
                .find(|w| self.rows[*w] == key)
                .or_else(|| (0..count).find(|s| self.rows[*s] == key));
            if let Some(shown) = shown {
                self.showing[shown] = true;
                if !self.wanted.contains(&shown) {
                    self.wanted.insert(0, shown);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn on(name: &str) -> RowKey {
        Some(name.to_owned())
    }

    fn two_screens() -> Rows {
        let mut rows = Rows::new(1);
        rows.set_present(vec!["A".into(), "B".into()]);
        rows.replace(vec![on("A"), on("A"), on("B"), on("B")], vec![0, 2]);
        rows
    }

    #[test]
    fn one_shared_row_is_todays_spaces() {
        let mut rows = Rows::new(3);
        assert!(!rows.per_screen());
        assert!(rows.shows(0));
        rows.show(2);
        assert_eq!((rows.shows(0), rows.shows(2)), (false, true));
        assert_eq!(rows.shown_on("anything"), Some(2));
    }

    #[test]
    fn each_screen_shows_its_own() {
        let mut rows = two_screens();
        assert_eq!((rows.shown_on("A"), rows.shown_on("B")), (Some(0), Some(2)));
        rows.show(1);
        assert_eq!((rows.shown_on("A"), rows.shown_on("B")), (Some(1), Some(2)));
        rows.insert(1, on("A"));
        assert_eq!((rows.shown_on("A"), rows.shown_on("B")), (Some(2), Some(3)));
        assert_eq!(rows.row(&on("B")), vec![3, 4]);
        rows.remove(0);
        assert_eq!((rows.shown_on("A"), rows.shown_on("B")), (Some(1), Some(2)));
    }

    #[test]
    fn a_screen_that_goes_lends_its_row_and_takes_it_back() {
        let mut rows = two_screens();
        rows.show(3);
        rows.set_present(vec!["A".into()]);
        assert_eq!(rows.row(&on("A")), vec![0, 1, 2, 3]);
        // The first screen keeps showing its own.
        assert_eq!(rows.shown_on("A"), Some(0));
        assert!(!rows.shows(3));
        rows.show(1);
        rows.set_present(vec!["A".into(), "B".into()]);
        assert_eq!((rows.shown_on("A"), rows.shown_on("B")), (Some(1), Some(3)));
    }

    #[test]
    fn a_screen_back_on_another_connector_takes_its_row() {
        let mut rows = two_screens();
        rows.show(3);
        rows.set_present(vec!["A".into()]);
        rows.rename("B", "C");
        rows.set_present(vec!["A".into(), "C".into()]);
        assert_eq!(rows.row(&on("C")), vec![2, 3]);
        assert_eq!(rows.shown_on("C"), Some(3));
    }

    #[test]
    fn a_new_screen_without_spaces_shows_the_shared_row() {
        let rows = Rows::new(2);
        assert_eq!(rows.row_on("B"), Some(None));
        let rows = two_screens();
        assert_eq!(rows.row_on("C"), None);
    }
}
