//! A virtual trackpad: the remote's surface as the compositor takes any trackpad's, so the pointer's speed, tapping,
//! two fingers to scroll and a click that doesn't slide are libinput's and the person's own settings.

use std::io;

use crate::touch::{FINGERS, Point, Touches, X, Y};
use crate::uinput::{Axis, Can, Device, EV_ABS, EV_KEY};

const PRODUCT: u16 = 2;

// linux/input-event-codes.h.
const BTN_LEFT: u16 = 0x110;
const BTN_TOOL_FINGER: u16 = 0x145;
const BTN_TOUCH: u16 = 0x14a;
const BTN_TOOL_DOUBLETAP: u16 = 0x14d;
const ABS_X: u16 = 0;
const ABS_Y: u16 = 1;
const ABS_MT_SLOT: u16 = 0x2f;
const ABS_MT_POSITION_X: u16 = 0x35;
const ABS_MT_POSITION_Y: u16 = 0x36;
const ABS_MT_TRACKING_ID: u16 = 0x39;
const INPUT_PROP_POINTER: u16 = 0;
const INPUT_PROP_BUTTONPAD: u16 = 2;

/// Units a millimetre. The surface is about 30 mm across; it says it is nearly twice that, so a thumb's short stroke
/// crosses the screen. Under 50 mm tall, libinput looks for no resting thumb, and under 70 wide for no palm: here the
/// thumb is the finger.
const PER_MM: i32 = 18;
const MIDDLE: Point = Point {
    x: (X.0 + X.1) / 2,
    y: (Y.0 + Y.1) / 2,
};

type Event = (u16, u16, i32);

pub(crate) struct Pad {
    device: Device,
    state: State,
}

impl Pad {
    pub(crate) fn open() -> io::Result<Self> {
        let axis = |code, (from, to): (i32, i32)| Axis {
            code,
            from,
            to,
            per_mm: PER_MM,
        };
        let count = |code, to: i32| Axis {
            code,
            from: 0,
            to,
            per_mm: 0,
        };
        let can = Can {
            keys: &[BTN_LEFT, BTN_TOOL_FINGER, BTN_TOUCH, BTN_TOOL_DOUBLETAP],
            axes: &[
                axis(ABS_X, X),
                axis(ABS_Y, Y),
                count(ABS_MT_SLOT, FINGERS as i32 - 1),
                axis(ABS_MT_POSITION_X, X),
                axis(ABS_MT_POSITION_Y, Y),
                count(ABS_MT_TRACKING_ID, i32::from(u16::MAX)),
            ],
            properties: &[INPUT_PROP_POINTER, INPUT_PROP_BUTTONPAD],
        };
        Ok(Self {
            device: Device::make("Dashi Remote Trackpad", PRODUCT, &can)?,
            state: State::default(),
        })
    }

    pub(crate) fn touch(&mut self, touches: &Touches) -> io::Result<()> {
        self.device.send(&self.state.touch(touches.fingers))
    }

    /// The center button, as the trackpad's own click.
    pub(crate) fn click(&mut self, down: bool) -> io::Result<()> {
        for events in self.state.click(down) {
            self.device.send(&events)?;
        }
        Ok(())
    }

    /// Nothing touches it and nothing is held.
    pub(crate) fn release(&mut self) -> io::Result<()> {
        self.click(false)?;
        self.device.send(&self.state.touch([None; FINGERS]))
    }
}

/// The fingers as the trackpad last said them.
#[derive(Debug, Default)]
struct State {
    fingers: [Option<Point>; FINGERS],
    /// The number the last finger to come down was given: each one's is its own.
    last: u16,
    down: bool,
    /// The click came with no finger said: one is said in the middle while it lasts, since a trackpad's click is its
    /// fingers'.
    stand_in: bool,
}

impl State {
    fn touch(&mut self, now: [Option<Point>; FINGERS]) -> Vec<Event> {
        if self.stand_in && now == [None; FINGERS] {
            return Vec::new();
        }
        self.stand_in = false;
        let before = self.count();
        let mut events = Vec::new();
        for (slot, (was, is)) in (0i32..).zip(self.fingers.iter().zip(now)) {
            if *was == is {
                continue;
            }
            events.push((EV_ABS, ABS_MT_SLOT, slot));
            match is {
                Some(point) => {
                    if was.is_none() {
                        self.last = self.last.wrapping_add(1);
                        events.push((EV_ABS, ABS_MT_TRACKING_ID, i32::from(self.last)));
                    }
                    events.push((EV_ABS, ABS_MT_POSITION_X, point.x));
                    events.push((EV_ABS, ABS_MT_POSITION_Y, down_from(point.y)));
                }
                None => events.push((EV_ABS, ABS_MT_TRACKING_ID, -1)),
            }
        }
        self.fingers = now;
        let count = self.count();
        if count != before {
            events.push((EV_KEY, BTN_TOUCH, i32::from(count > 0)));
            events.push((EV_KEY, BTN_TOOL_FINGER, i32::from(count == 1)));
            events.push((EV_KEY, BTN_TOOL_DOUBLETAP, i32::from(count == 2)));
        }
        if let Some(first) = now.iter().flatten().next()
            && !events.is_empty()
        {
            events.push((EV_ABS, ABS_X, first.x));
            events.push((EV_ABS, ABS_Y, down_from(first.y)));
        }
        events
    }

    /// The click, with the finger it needs before and after it.
    fn click(&mut self, down: bool) -> Vec<Vec<Event>> {
        if self.down == down {
            return Vec::new();
        }
        self.down = down;
        let mut frames = Vec::new();
        if down && self.count() == 0 {
            frames.push(self.touch([Some(MIDDLE), None]));
            self.stand_in = true;
        }
        frames.push(vec![(EV_KEY, BTN_LEFT, i32::from(down))]);
        if !down && self.stand_in {
            self.stand_in = false;
            frames.push(self.touch([None; FINGERS]));
        }
        frames
    }

    fn count(&self) -> usize {
        self.fingers.iter().flatten().count()
    }
}

/// The remote's y goes up; a trackpad's goes down.
const fn down_from(y: i32) -> i32 {
    Y.0 + Y.1 - y
}

#[cfg(test)]
mod tests {
    use super::*;

    const AT: Point = Point { x: -400, y: 100 };

    fn value(events: &[Event], code: u16, kind: u16) -> Option<i32> {
        events
            .iter()
            .find(|event| (event.0, event.1) == (kind, code))
            .map(|event| event.2)
    }

    #[test]
    fn a_finger_comes_moves_and_goes() {
        let mut state = State::default();
        let came = state.touch([Some(AT), None]);
        assert_eq!(value(&came, ABS_MT_TRACKING_ID, EV_ABS), Some(1));
        assert_eq!(value(&came, BTN_TOUCH, EV_KEY), Some(1));
        let moved = state.touch([Some(Point { y: 150, ..AT }), None]);
        assert_eq!(value(&moved, ABS_MT_TRACKING_ID, EV_ABS), None);
        assert_eq!(
            value(&moved, ABS_MT_POSITION_Y, EV_ABS),
            Some(-500),
            "up is less"
        );
        assert_eq!(state.touch([Some(Point { y: 150, ..AT }), None]), []);
        let went = state.touch([None, None]);
        assert_eq!(value(&went, ABS_MT_TRACKING_ID, EV_ABS), Some(-1));
        assert_eq!(value(&went, BTN_TOUCH, EV_KEY), Some(0));
    }

    #[test]
    fn a_click_without_a_finger_brings_one_for_as_long_as_it_lasts() {
        let mut state = State::default();
        assert_eq!(state.click(true).len(), 2);
        assert_eq!(
            state.touch([None, None]),
            [],
            "an empty report doesn't lift it"
        );
        let up = state.click(false);
        assert_eq!(
            up.first().map(Vec::as_slice),
            Some([(EV_KEY, BTN_LEFT, 0)].as_slice())
        );
        assert_eq!(state.count(), 0);
        assert!(state.click(false).is_empty());
    }

    #[test]
    fn a_click_under_a_finger_is_only_the_click() {
        let mut state = State::default();
        state.touch([Some(AT), None]);
        assert_eq!(state.click(true), [vec![(EV_KEY, BTN_LEFT, 1)]]);
        assert_eq!(state.click(false), [vec![(EV_KEY, BTN_LEFT, 0)]]);
        assert_eq!(state.count(), 1);
    }

    #[test]
    fn two_fingers_are_two_to_scroll_with() {
        let mut state = State::default();
        state.touch([Some(AT), None]);
        let second = state.touch([Some(AT), Some(MIDDLE)]);
        assert_eq!(value(&second, BTN_TOOL_FINGER, EV_KEY), Some(0));
        assert_eq!(value(&second, BTN_TOOL_DOUBLETAP, EV_KEY), Some(1));
        assert_eq!(value(&second, BTN_TOUCH, EV_KEY), Some(1));
    }
}
