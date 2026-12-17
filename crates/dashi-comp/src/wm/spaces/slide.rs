//! A switch between Spaces as it slides, one row's at a time (each screen's own, D1640): the timer that finishes it, its
//! easing, and where each window is drawn meanwhile.

use std::time::{Duration, Instant};

use smithay::{
    reexports::calloop::timer::{TimeoutAction, Timer},
    utils::{Logical, Point},
};

use super::Slide;
use crate::state::Dashi;

/// How long a switch slides.
const SLIDE: Duration = Duration::from_millis(250);
/// Eased progress for a slide's linear `t`.
fn ease(t: f64) -> f64 {
    let t = t.clamp(0.0, 1.0);
    1.0 - (1.0 - t).powi(3)
}
impl Dashi {
    /// Finish at `target` from wherever a held slide in its row is (or back to the Space it shows).
    pub(super) fn animate_to(&mut self, target: usize) {
        let row = self.spaces.rows.row_of(target).cloned().unwrap_or_default();
        let Some(from) = self.spaces.rows.shown_in(&row) else {
            return;
        };
        let held = self.spaces.slide_of(from);
        let (start, toward) = match held {
            // Going back: the slide runs down from where it was held.
            Some(slide) if target == from => (slide.at, slide.to),
            Some(slide) if target == slide.to => (slide.at, target),
            _ => (0.0, target),
        };
        self.spaces.slides.retain(|slide| slide.from != from);
        if toward == from || self.chrome_style.reduce_motion {
            if target != from {
                self.switch_space_now(target);
            }
            return;
        }
        let back = target == from;
        self.spaces.slides.push(Slide {
            from,
            to: toward,
            at: start,
        });
        let began = Instant::now();
        let remaining = if back { start } else { 1.0 - start };
        let length = SLIDE.mul_f64(remaining.max(0.2));
        let frame = Duration::from_millis(8);
        let _ = self
            .loop_handle
            .insert_source(Timer::from_duration(frame), move |_, _, state| {
                // Found again by its row: Spaces added or removed meanwhile renumber it.
                let Some(index) = state
                    .spaces
                    .slides
                    .iter()
                    .position(|slide| state.spaces.rows.row_of(slide.from) == Some(&row))
                else {
                    return TimeoutAction::Drop;
                };
                state.wake_row(&row);
                let t = ease(began.elapsed().as_secs_f64() / length.as_secs_f64());
                let slide = &mut state.spaces.slides[index];
                slide.at = if back {
                    start * (1.0 - t)
                } else {
                    start + (1.0 - start) * t
                };
                if t < 1.0 {
                    return TimeoutAction::ToDuration(frame);
                }
                let toward = slide.to;
                state.spaces.slides.remove(index);
                if !back {
                    state.switch_space_now(toward);
                }
                TimeoutAction::Drop
            });
    }

    /// Where a window on Space `space` is drawn during its row's slide, by the slide's offset (logical, x).
    pub(crate) fn slide_offset(&self, space: usize, width: i32) -> Option<Point<i32, Logical>> {
        let slide = self.spaces.slide_of(space)?;
        let dir = if slide.to > slide.from { 1.0 } else { -1.0 };
        let w = f64::from(width);
        let dx = if space == slide.from {
            -dir * slide.at * w
        } else if space == slide.to {
            dir * (1.0 - slide.at) * w
        } else {
            return None;
        };
        Some(Point::from((dx.round() as i32, 0)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slides_ease_out_and_stay_in_range() {
        assert_eq!(ease(0.0), 0.0);
        assert_eq!(ease(1.0), 1.0);
        assert_eq!(ease(2.0), 1.0);
        assert!(ease(0.5) > 0.5, "fast first, then slow");
    }
}
