//! The last few motion reports and where the pointer is drawn from them.
//!
//! A mouse that reports every 7.5 ms puts one report in some 75 Hz frames and
//! two in others, so a steady swipe drawn at the last report steps 53, 79,
//! 48, 89 points. Drawn instead where the pointer was one report gap ago,
//! between the two reports around that time, it steps evenly, a gap late
//! (10 ms at most). It never guesses past the last report, so it cannot
//! overshoot a stop or a turn. Reports `FAST_GAP` apart or closer are drawn
//! as they come, as before (decisions.md D1661).

use std::collections::VecDeque;
use std::time::Duration;

use smithay::utils::{Logical, Point};

/// Reports kept: enough to cover the delay at any rate it applies to.
const KEPT: usize = 8;
/// Gaps the report rate is measured over.
const GAPS: usize = 16;
/// Gaps measured before the pointer is drawn late at all.
const GAPS_NEEDED: usize = 4;
/// A gap longer than this is a pause: the mouse had stopped. It is not
/// measured, and the motion after it starts from where the pointer rested.
pub(crate) const PAUSE: Duration = Duration::from_millis(25);
/// The most the pointer is drawn late.
pub(crate) const MOST_DELAY: Duration = Duration::from_millis(10);
/// Reports this close (some 700 a second and up: a 1000 Hz mouse) are drawn
/// as they come: their steps are even within a few percent already, most of
/// it the frames' own timing, and a millisecond late buys little (D1661).
pub(crate) const FAST_GAP: Duration = Duration::from_micros(1_500);
/// Two places this close are the same place.
const SAME: f64 = 1e-6;

/// Where a report came from: a device, on a screen.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub(crate) struct Source {
    pub device: String,
    pub screen: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
struct Report {
    at: Duration,
    place: Point<f64, Logical>,
}

/// The reports of one motion, and the rate its device reports at.
#[derive(Debug, Default)]
pub(crate) struct Trail {
    reports: VecDeque<Report>,
    gaps: VecDeque<Duration>,
    source: Source,
    shade: usize,
}

fn same(a: Point<f64, Logical>, b: Point<f64, Logical>) -> bool {
    (a.x - b.x).abs() < SAME && (a.y - b.y).abs() < SAME
}

impl Trail {
    /// A report at `at` moved the pointer from `from` to `to`.
    pub(crate) fn report(
        &mut self,
        at: Duration,
        from: Point<f64, Logical>,
        to: Point<f64, Logical>,
        source: &Source,
    ) {
        if source.device != self.source.device {
            self.gaps.clear();
        }
        let last = self.reports.back().copied();
        let same_source = *source == self.source;
        self.source = source.clone();
        let gap = last
            .filter(|_| same_source)
            .and_then(|last| at.checked_sub(last.at));
        if let Some(gap) = gap.filter(|gap| *gap <= PAUSE && !gap.is_zero()) {
            self.gaps.push_back(gap);
            if self.gaps.len() > GAPS {
                self.gaps.pop_front();
            }
        }
        let rested = last.is_some_and(|last| same(last.place, from));
        match gap {
            // The same motion, on.
            Some(gap) if rested && gap <= PAUSE => {}
            // After a pause: from where it rested, one gap before this report.
            Some(_) if rested => {
                let gap = self.gap().unwrap_or(Duration::ZERO);
                self.reports.clear();
                self.reports.push_back(Report {
                    at: at.saturating_sub(gap),
                    place: from,
                });
            }
            // Moved by something else (a warp), another screen or device, or
            // the first report: afresh, at the true place.
            _ => self.reports.clear(),
        }
        self.reports.push_back(Report { at, place: to });
        if self.reports.len() > KEPT {
            self.reports.pop_front();
        }
    }

    /// Start afresh: the next report is drawn where it lands (an absolute
    /// device, a locked pointer). The rate measured is kept.
    pub(crate) fn afresh(&mut self) {
        self.reports.clear();
    }

    /// The device's report gap, once measured.
    pub(crate) fn gap(&self) -> Option<Duration> {
        if self.gaps.len() < GAPS_NEEDED {
            return None;
        }
        let sum: Duration = self.gaps.iter().sum();
        Some(sum / self.gaps.len() as u32)
    }

    /// How late the pointer is drawn: one gap, at most `MOST_DELAY`; none for
    /// a fast device or one not yet measured.
    pub(crate) fn delay(&self) -> Option<Duration> {
        self.gap()
            .filter(|gap| *gap > FAST_GAP)
            .map(|gap| gap.min(MOST_DELAY))
    }

    /// Measure at the report rate, independent of how often a screen draws.
    /// The speed needed to leave a shade is a little below the speed needed
    /// to enter it, so small fluctuations near a threshold cannot flash it.
    pub(super) fn measure_contrast(&mut self, enabled: bool) {
        if !enabled {
            self.shade = 0;
            return;
        }
        let speed = self.speed();
        let enter = [1200.0, 2200.0, 3200.0];
        let leave = [1000.0, 1900.0, 2800.0];
        self.shade = (0..enter.len())
            .take_while(|&i| speed >= if i < self.shade { leave[i] } else { enter[i] })
            .count();
    }

    fn speed(&self) -> f64 {
        const WINDOW: Duration = Duration::from_millis(16);
        let Some(last) = self.reports.back() else {
            return 0.0;
        };
        if self.reports.len() < 3 {
            return 0.0;
        }
        let mut first = last;
        for report in self.reports.iter().rev().skip(1) {
            first = report;
            if last.at.saturating_sub(first.at) >= WINDOW {
                break;
            }
        }
        let elapsed = last.at.saturating_sub(first.at);
        if elapsed < Duration::from_micros(500) {
            return 0.0;
        }
        let delta = last.place - first.place;
        delta.x.hypot(delta.y) / elapsed.as_secs_f64()
    }

    /// A warp or a stop restores full contrast. Let the next report arrive
    /// before stepping back up, within the frames input already wakes.
    pub(super) fn opacity(&self, now: Duration, truth: Point<f64, Logical>) -> f32 {
        let Some(last) = self.reports.back() else {
            return 1.0;
        };
        let age = now.saturating_sub(last.at);
        if age >= PAUSE || !same(last.place, truth) {
            return 1.0;
        }
        let remaining = match age.as_millis() {
            0..=17 => 3,
            18..=21 => 2,
            _ => 1,
        };
        [1.0, 0.9, 0.8, 0.7][self.shade.min(remaining)]
    }

    /// Where the pointer is drawn at `now`, its true place being `truth`.
    pub(crate) fn place(&self, now: Duration, truth: Point<f64, Logical>) -> Point<f64, Logical> {
        let (Some(delay), Some(last)) = (self.delay(), self.reports.back()) else {
            return truth;
        };
        // Moved since by something else: drawn where it is.
        if !same(last.place, truth) {
            return truth;
        }
        let Some(t) = now.checked_sub(delay) else {
            return truth;
        };
        if t >= last.at {
            return truth;
        }
        let mut after = *last;
        for report in self.reports.iter().rev().skip(1) {
            if report.at <= t {
                let span = (after.at - report.at).as_secs_f64();
                let share = if span > 0.0 {
                    (t - report.at).as_secs_f64() / span
                } else {
                    1.0
                };
                return report.place + (after.place - report.place).upscale(share);
            }
            after = *report;
        }
        after.place
    }
}
