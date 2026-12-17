//! Swipes as steps: a quick stroke across the surface presses an arrow, and a longer one presses it again. Only a
//! stroke counts, not a thumb on its way to a button: it must be quick, and a button pressed under it ends it.

use crate::touch::{Point, Touches};

const UP: u16 = 103;
const LEFT: u16 = 105;
const RIGHT: u16 = 106;
const DOWN: u16 = 108;

/// How far a stroke goes for its first step, and for each one after (the surface is about 1000 across).
const FIRST: i32 = 170;
const NEXT: i32 = 260;
/// The first step's time at most, in ticks of the remote's clock: 220 ms. Slower is a thumb finding its place.
const QUICK: u16 = 2 * 220;
/// Steps one stroke can make.
const MOST: u8 = 3;

#[derive(Debug, Default)]
pub(crate) struct Steps {
    stroke: Option<Stroke>,
    /// What is down came down for something else: it is no stroke until it lifts.
    waiting: bool,
}

#[derive(Debug, Clone, Copy)]
struct Stroke {
    from: Point,
    since: u16,
    /// The arrow it presses, once it has pressed one: a stroke keeps its way.
    key: Option<u16>,
    steps: u8,
    /// A button was pressed under it: no more steps until the thumb lifts.
    over: bool,
}

impl Steps {
    /// The arrow this moment presses, if any.
    pub(crate) fn touch(&mut self, touches: &Touches) -> Option<u16> {
        let Some(at) = touches.fingers[0] else {
            *self = Self::default();
            return None;
        };
        if self.waiting {
            return None;
        }
        let stroke = self.stroke.get_or_insert(Stroke {
            from: at,
            since: touches.clock,
            key: None,
            steps: 0,
            over: false,
        });
        if stroke.over || stroke.steps == MOST {
            return None;
        }
        let (x, y) = (at.x - stroke.from.x, at.y - stroke.from.y);
        if let Some(key) = stroke.key {
            if along(key, x, y) < NEXT {
                return None;
            }
        } else {
            if touches.clock.wrapping_sub(stroke.since) > QUICK {
                // Too slow: a stroke may still begin from here.
                (stroke.from, stroke.since) = (at, touches.clock);
                return None;
            }
            if x.abs().max(y.abs()) < FIRST {
                return None;
            }
            stroke.key = Some(match (x.abs() > y.abs(), x > 0, y > 0) {
                (true, true, _) => RIGHT,
                (true, false, _) => LEFT,
                (false, _, true) => UP,
                (false, _, false) => DOWN,
            });
        }
        stroke.from = at;
        stroke.steps += 1;
        stroke.key
    }

    /// A thumb that is down already strokes nothing.
    pub(crate) fn wait_for_lift(&mut self) {
        self.waiting = true;
    }

    /// A button went down: the thumb was pressing, not stroking.
    pub(crate) fn pressed(&mut self) {
        if let Some(stroke) = &mut self.stroke {
            stroke.over = true;
        }
    }
}

const fn along(key: u16, x: i32, y: i32) -> i32 {
    match key {
        RIGHT => x,
        LEFT => -x,
        UP => y,
        _ => -y,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(clock: u16, x: i32, y: i32) -> Touches {
        Touches {
            clock,
            fingers: [Some(Point { x, y }), None],
        }
    }

    const LIFTED: Touches = Touches {
        clock: 0,
        fingers: [None, None],
    };

    /// A stroke from one place to another in `ms`, a report each 15.
    fn stroke(steps: &mut Steps, from: (i32, i32), to: (i32, i32), ms: i32) -> Vec<u16> {
        let part = |a: i32, b: i32, t: i32| a + (b - a) * t / ms;
        let keys = (0..=ms / 15)
            .filter_map(|n| {
                let t = n * 15;
                let clock = u16::try_from(t * 2).expect("a short stroke");
                steps.touch(&at(clock, part(from.0, to.0, t), part(from.1, to.1, t)))
            })
            .collect();
        steps.touch(&LIFTED);
        keys
    }

    #[test]
    fn a_quick_stroke_is_a_step_its_way() {
        let mut steps = Steps::default();
        assert_eq!(stroke(&mut steps, (-600, 0), (-350, 40), 120), [RIGHT]);
        assert_eq!(stroke(&mut steps, (-350, 0), (-600, 40), 200), [LEFT]);
        assert_eq!(stroke(&mut steps, (-450, -300), (-430, -50), 120), [UP]);
        assert_eq!(stroke(&mut steps, (-450, 0), (-430, -250), 120), [DOWN]);
    }

    #[test]
    fn a_long_one_is_more_and_three_at_most() {
        let mut steps = Steps::default();
        assert_eq!(
            stroke(&mut steps, (-900, 0), (-300, 0), 240),
            [RIGHT, RIGHT]
        );
        assert_eq!(stroke(&mut steps, (-950, 0), (950, 0), 300).len(), 3);
    }

    #[test]
    fn a_resting_or_wandering_thumb_is_none() {
        let mut steps = Steps::default();
        assert_eq!(stroke(&mut steps, (-450, 0), (-430, 10), 2000), []);
        assert_eq!(stroke(&mut steps, (-700, 0), (-200, 0), 1500), []);
    }

    #[test]
    fn a_button_ends_the_stroke() {
        let mut steps = Steps::default();
        steps.touch(&at(0, -600, 0));
        steps.pressed();
        assert_eq!(steps.touch(&at(60, -100, 0)), None);
        steps.touch(&LIFTED);
        assert_eq!(stroke(&mut steps, (-600, 0), (-350, 0), 120), [RIGHT]);
    }

    #[test]
    fn a_thumb_that_was_down_before_is_none() {
        let mut steps = Steps::default();
        steps.wait_for_lift();
        assert_eq!(stroke(&mut steps, (-600, 0), (-350, 0), 120), []);
        assert_eq!(stroke(&mut steps, (-600, 0), (-350, 0), 120), [RIGHT]);
    }

    #[test]
    fn the_remotes_clock_may_go_round() {
        let mut steps = Steps::default();
        steps.touch(&at(65_500, -600, 0));
        assert_eq!(steps.touch(&at(40, -350, 0)), Some(RIGHT));
    }
}
