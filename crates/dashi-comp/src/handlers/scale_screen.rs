//! The screen a window draws for, and so the fractional scale it is told
//! (surface.rs): the one most of its frame is on, kept while it moves until
//! another holds clearly more of it.
//!
//! Not smithay's primary scan-out output. That one is chosen anew after each
//! screen's frame, and its rule prefers the screen with the higher refresh
//! rate: a window across a 120 Hz laptop panel at 1.75 and a 60 Hz screen at
//! 2 was told 1.75, then 2, then 1.75 as the two screens drew it in turn.
//! Each time it drew itself again at the new scale and its frame changed by a
//! pixel, which made the screens draw it again: it shook while anything in it
//! moved (D1800). The primary output still paces frame callbacks.

use std::sync::{Mutex, PoisonError};

use smithay::{desktop::Window, output::Output};

use crate::state::Dashi;

/// Another screen takes a window over once it holds this share of the
/// window's area more than the screen it draws for (one tenth).
const SWITCH_SHARE: i64 = 10;

/// The name of the screen a window draws for, in the window's user data.
#[derive(Default)]
struct ScaleScreen(Mutex<Option<String>>);

impl Dashi {
    /// The screen `window` draws for (and remembers it): most of its frame,
    /// with the margin above; None when it is on no screen.
    pub(crate) fn scale_output(&self, window: &Window) -> Option<Output> {
        let frame = self.space.element_geometry(window)?;
        let outputs = self.space.outputs_for_element(window);
        let overlaps: Vec<i64> = outputs
            .iter()
            .map(|output| {
                self.space
                    .output_geometry(output)
                    .and_then(|screen| screen.intersection(frame))
                    .map_or(0, |overlap| {
                        i64::from(overlap.size.w) * i64::from(overlap.size.h)
                    })
            })
            .collect();
        let kept = window
            .user_data()
            .get_or_insert_threadsafe(ScaleScreen::default);
        let mut name = kept.0.lock().unwrap_or_else(PoisonError::into_inner);
        let current = name
            .as_ref()
            .and_then(|name| outputs.iter().position(|output| &output.name() == name));
        let area = i64::from(frame.size.w) * i64::from(frame.size.h);
        let output = outputs.get(pick(current, &overlaps, area)?)?.clone();
        *name = Some(output.name());
        Some(output)
    }
}

/// Of the screens a window is on (`overlaps`: how much of it each shows), the
/// one it draws for: `current` while no other shows a tenth of `area` more
/// than it does, else the one that shows most. With nothing shown anywhere
/// (only its shadow is on screen), `current` or the first.
fn pick(current: Option<usize>, overlaps: &[i64], area: i64) -> Option<usize> {
    let most = overlaps
        .iter()
        .enumerate()
        .filter(|(_, overlap)| **overlap > 0)
        .max_by_key(|(_, overlap)| **overlap);
    let Some((best, &most)) = most else {
        return current.or((!overlaps.is_empty()).then_some(0));
    };
    let held = current.and_then(|index| overlaps.get(index).map(|overlap| (index, *overlap)));
    match held {
        Some((index, held)) if held > 0 && most - held <= area / SWITCH_SHARE => Some(index),
        _ => Some(best),
    }
}

#[cfg(test)]
mod tests {
    use super::pick;

    const AREA: i64 = 1000;

    #[test]
    fn a_new_window_draws_for_the_screen_most_of_it_is_on() {
        assert_eq!(pick(None, &[300, 700], AREA), Some(1));
        assert_eq!(pick(None, &[1000], AREA), Some(0));
    }

    #[test]
    fn a_window_across_the_middle_keeps_its_screen() {
        // Its frame grows or shrinks by a pixel at the new scale: it stays.
        assert_eq!(pick(Some(0), &[499, 501], AREA), Some(0));
        assert_eq!(pick(Some(1), &[501, 499], AREA), Some(1));
        assert_eq!(pick(Some(0), &[450, 550], AREA), Some(0));
    }

    #[test]
    fn a_window_moved_over_goes_to_the_other_screen() {
        assert_eq!(pick(Some(0), &[440, 560], AREA), Some(1));
        assert_eq!(pick(Some(0), &[0, 1000], AREA), Some(1));
    }

    #[test]
    fn a_screen_it_left_or_one_that_went_is_not_kept() {
        assert_eq!(pick(Some(0), &[0, 600], AREA), Some(1));
        assert_eq!(pick(Some(5), &[400, 600], AREA), Some(1));
    }

    #[test]
    fn only_a_shadow_on_screen_keeps_what_it_had() {
        assert_eq!(pick(Some(1), &[0, 0], AREA), Some(1));
        assert_eq!(pick(None, &[0, 0], AREA), Some(0));
        assert_eq!(pick(None, &[], AREA), None);
    }
}
