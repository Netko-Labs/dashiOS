//! The trackpad's touches, played back evenly. The remote looks at its surface every 15 ms but its reports arrive in
//! bursts, two or three together and then nothing for 45 ms: written as they come, the pointer leaps. So they are
//! played a moment late, by the remote's own clock, with the places between them filled in.

use std::collections::VecDeque;
use std::time::Duration;

use crate::touch::{FINGERS, Point, TICK_US, Touches};

/// How late: the 15 ms to the next report, and what nine in ten of a burst's are late by (measured on an A2854).
const DELAY: Duration = Duration::from_millis(24);
/// How often a place is said while a finger moves.
const EVERY: Duration = Duration::from_millis(8);

type Fingers = [Option<Point>; FINGERS];

/// A report at its moment, from the stroke's first.
#[derive(Debug, Clone, Copy)]
struct Heard {
    at: Duration,
    fingers: Fingers,
}

#[derive(Debug, Default)]
pub(crate) struct Glide {
    waiting: VecDeque<Heard>,
    /// The last report played; what is between it and the next is filled in.
    from: Option<Heard>,
    /// The newest report's clock and moment.
    newest: Option<(u16, Duration)>,
    /// The stroke's beginning by our clock: that of the report that was least late.
    began: Duration,
}

impl Glide {
    pub(crate) fn hear(&mut self, touches: &Touches, now: Duration) {
        // Between strokes the remote says nothing, and its clock may have gone round.
        let resting = self.waiting.is_empty() && self.from.is_none_or(|from| lifted(from.fingers));
        let at = match self.newest {
            Some((clock, at)) if !resting => {
                at + Duration::from_micros(u64::from(touches.clock.wrapping_sub(clock)) * TICK_US)
            }
            _ => {
                self.from = None;
                self.began = now;
                Duration::ZERO
            }
        };
        self.newest = Some((touches.clock, at));
        self.began = self.began.min(now.saturating_sub(at));
        self.waiting.push_back(Heard {
            at,
            fingers: touches.fingers,
        });
    }

    /// How long until there is something to say; None when nothing waits.
    pub(crate) fn wait(&self) -> Option<Duration> {
        (!self.waiting.is_empty()).then_some(EVERY)
    }

    /// What the fingers did by now. One that came or went is said on its own.
    pub(crate) fn play(&mut self, now: Duration) -> Vec<Fingers> {
        let mut said = Vec::new();
        let Some(moment) = now.checked_sub(self.began + DELAY) else {
            return said;
        };
        while let Some(next) = self.waiting.pop_front_if(|next| next.at <= moment) {
            let before = self.from.map_or([None; FINGERS], |from| from.fingers);
            if !same(before, next.fingers) {
                said.push(before);
                said.push(next.fingers);
            }
            self.from = Some(next);
        }
        if let Some(from) = self.from {
            said.push(match self.waiting.front() {
                Some(to) if same(from.fingers, to.fingers) => between(&from, to, moment),
                _ => from.fingers,
            });
        }
        said
    }
}

fn lifted(fingers: Fingers) -> bool {
    fingers.iter().all(Option::is_none)
}

/// The same fingers are down.
fn same(one: Fingers, other: Fingers) -> bool {
    one.map(|finger| finger.is_some()) == other.map(|finger| finger.is_some())
}

fn between(from: &Heard, to: &Heard, moment: Duration) -> Fingers {
    let whole = (to.at - from.at).as_secs_f64().max(f64::EPSILON);
    let part = (moment.saturating_sub(from.at).as_secs_f64() / whole).min(1.0);
    // The surface is a thousand across: rounding is all that is lost.
    #[expect(clippy::cast_possible_truncation, reason = "between two i32s")]
    let mix = |a: i32, b: i32| a + (f64::from(b - a) * part).round() as i32;
    std::array::from_fn(|finger| {
        from.fingers[finger]
            .zip(to.fingers[finger])
            .map(|(a, b)| Point {
                x: mix(a.x, b.x),
                y: mix(a.y, b.y),
            })
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn ms(ms: u64) -> Duration {
        Duration::from_millis(ms)
    }

    /// A finger at `x`, `at` ms by the remote's clock.
    fn one(at: u16, x: i32) -> Touches {
        Touches {
            clock: at.wrapping_mul(2).wrapping_add(65_500),
            fingers: [Some(Point { x, y: 0 }), None],
        }
    }

    fn lift(at: u16) -> Touches {
        Touches {
            fingers: [None, None],
            ..one(at, 0)
        }
    }

    fn x(fingers: Fingers) -> Option<i32> {
        fingers[0].map(|point| point.x)
    }

    #[test]
    fn a_burst_is_played_as_evenly_as_it_was_made() {
        let mut glide = Glide::default();
        // Made 15 ms apart; after the first, three arrive together.
        glide.hear(&one(0, 0), ms(100));
        let mut places = Vec::new();
        for now in (100..180).step_by(8) {
            if now == 148 {
                for step in 1..=3 {
                    glide.hear(&one(step * 15, i32::from(step) * 30), ms(148));
                }
            }
            if let Some(&last) = glide.play(ms(now)).last() {
                places.push(x(last).expect("a finger"));
            }
        }
        let leaps: Vec<i32> = places.windows(2).map(|two| two[1] - two[0]).collect();
        assert_eq!(places.last(), Some(&90));
        assert!(
            leaps.iter().all(|&leap| (0..=50).contains(&leap)),
            "{places:?}"
        );
    }

    #[test]
    fn between_two_reports_it_is_between_them() {
        let mut glide = Glide::default();
        glide.hear(&one(0, 0), ms(100));
        glide.hear(&one(16, 160), ms(116));
        assert_eq!(glide.play(ms(110)), Vec::<Fingers>::new());
        let at = |glide: &mut Glide, now| glide.play(ms(now)).last().copied().and_then(x);
        assert_eq!(at(&mut glide, 132), Some(80));
        assert_eq!(at(&mut glide, 136), Some(120));
        assert_eq!(at(&mut glide, 148), Some(160));
        assert_eq!(glide.wait(), None);
    }

    #[test]
    fn a_finger_that_lifts_lifts_where_it_was_and_the_next_stroke_begins_anew() {
        let mut glide = Glide::default();
        glide.hear(&one(0, 0), ms(100));
        glide.hear(&one(15, 60), ms(115));
        glide.hear(&lift(30), ms(130));
        let said = glide.play(ms(200));
        let places: Vec<_> = said.iter().copied().map(x).collect();
        assert_eq!(places, [None, Some(0), Some(60), None, None]);
        assert_eq!(glide.wait(), None);
        // A minute later, by a clock that went round.
        glide.hear(&one(7, -400), ms(60_000));
        assert!(glide.play(ms(60_010)).is_empty());
        assert_eq!(
            glide.play(ms(60_024)).last().copied().and_then(x),
            Some(-400)
        );
    }
}
