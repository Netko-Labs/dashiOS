//! The remote's touch surface: what its report says (docs/tv/notes/remote.md, "Touch"). Every report is the whole
//! state: a clock in half milliseconds, then seven bytes for each finger, of which the first three are where it is.

/// The report that holds the touches (its Report Reference's ID).
pub(crate) const TOUCH_REPORT: u8 = 0xFC;
/// What a touch report begins with.
const TOUCHES: u8 = 0x32;
const FINGER: usize = 7;
/// Fingers read: a remote is worked with a thumb, and two scroll.
pub(crate) const FINGERS: usize = 2;
/// A tick of the remote's clock, in microseconds (measured against ours over 22 578 reports).
pub(crate) const TICK_US: u64 = 500;

/// Where the surface goes from and to, measured on an A2854: x to the right, y up. Its middle is not 0.
pub(crate) const X: (i32, i32) = (-950, 50);
pub(crate) const Y: (i32, i32) = (-600, 250);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Point {
    pub(crate) x: i32,
    pub(crate) y: i32,
}

/// The fingers on the surface at a moment.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Touches {
    /// The remote's own clock, in its ticks (`TICK_US`); it goes round every 33 seconds.
    pub(crate) clock: u16,
    pub(crate) fingers: [Option<Point>; FINGERS],
}

/// A report's touches; None for one that is not a touch report.
pub(crate) fn touches(value: &[u8]) -> Option<Touches> {
    let [TOUCHES, low, high, _, rest @ ..] = value else {
        return None;
    };
    let mut fingers = [None; FINGERS];
    for (finger, bytes) in fingers.iter_mut().zip(rest.as_chunks::<FINGER>().0) {
        *finger = point(bytes);
    }
    Some(Touches {
        clock: u16::from_le_bytes([*low, *high]),
        fingers,
    })
}

/// A finger's place. One that has lifted is still said, for a frame or two, with no size and no pressure.
fn point(&[a, b, c, width, height, pressure, _]: &[u8; FINGER]) -> Option<Point> {
    if width == 0 && height == 0 && pressure == 0 {
        return None;
    }
    let x = signed(u16::from(a) | u16::from(b & 0x0f) << 8);
    let y = signed(u16::from(b >> 4) | u16::from(c) << 4);
    Some(Point {
        x: x.clamp(X.0, X.1),
        y: y.clamp(Y.0, Y.1),
    })
}

/// Twelve bits, signed.
fn signed(bits: u16) -> i32 {
    let value = i32::from(bits);
    if value >= 0x800 {
        value - 0x1000
    } else {
        value
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// A report with one finger there, as the remote sends it.
    pub(crate) fn report(clock: u16, x: i32, y: i32) -> Vec<u8> {
        let (x, y) = (x & 0xfff, y & 0xfff);
        let [low, high] = clock.to_le_bytes();
        let byte = |value: i32| u8::try_from(value & 0xff).expect("a byte");
        vec![
            TOUCHES,
            low,
            high,
            1,
            byte(x),
            byte(x >> 8 | y << 4),
            byte(y >> 4),
            0xd2,
            0xd0,
            9,
            0x62,
        ]
    }

    #[test]
    fn a_finger_is_where_the_bench_saw_it() {
        // Two frames of the A2854's bench: down, then lifted.
        let down = [
            0x32, 0x2c, 0x35, 0x01, 0xf0, 0xcd, 0xee, 0xcc, 0xcc, 0x08, 0x6a,
        ];
        let seen = touches(&down).expect("a touch report");
        assert_eq!(seen.clock, 0x352c);
        assert_eq!(seen.fingers, [Some(Point { x: -528, y: -276 }), None]);
        let lifted = [0x32, 0xe0, 0x35, 0, 0x43, 0x8d, 0xe1, 0, 0, 0, 0x6f];
        assert_eq!(touches(&lifted).map(|t| t.fingers), Some([None, None]));
    }

    #[test]
    fn two_fingers_are_two() {
        let mut two = report(5, -100, 20);
        two.extend_from_slice(&report(5, -300, -40)[4..]);
        let fingers = touches(&two).expect("a touch report").fingers;
        assert_eq!(
            fingers,
            [
                Some(Point { x: -100, y: 20 }),
                Some(Point { x: -300, y: -40 })
            ]
        );
    }

    #[test]
    fn what_is_not_a_touch_report_is_none() {
        assert_eq!(touches(&[]), None);
        assert_eq!(touches(&[0x10, 0, 0, 0]), None);
        // Cut short: no finger, rather than half of one.
        assert_eq!(
            touches(&report(5, -100, 20)[..9]).map(|t| t.fingers),
            Some([None, None])
        );
    }
}
