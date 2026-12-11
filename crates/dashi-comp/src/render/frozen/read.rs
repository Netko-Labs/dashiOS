//! Where in a held picture a capture reads: a rect of a screen, a window with
//! or without its shadow, or a few pixels around a point (the shell's loupe).
//! Pure geometry: logical rects in, the picture's own pixels out.

use smithay::utils::{Buffer, Logical, Point, Rectangle, Size};

/// A part of a held picture, in its pixels from the top-left.
pub(crate) type Region = Rectangle<i32, Buffer>;

/// `rect` (global logical) on a screen held at `area` and `scale`, in its picture of `size`
/// pixels: none when they do not meet.
pub(crate) fn screen_region(
    area: Rectangle<i32, Logical>,
    scale: f64,
    size: Size<i32, Buffer>,
    rect: Rectangle<i32, Logical>,
) -> Option<Region> {
    let rect = rect.intersection(area)?;
    let x0 = (f64::from(rect.loc.x - area.loc.x) * scale).round() as i32;
    let y0 = (f64::from(rect.loc.y - area.loc.y) * scale).round() as i32;
    let x1 = (f64::from(rect.loc.x + rect.size.w - area.loc.x) * scale).round() as i32;
    let y1 = (f64::from(rect.loc.y + rect.size.h - area.loc.y) * scale).round() as i32;
    clamp(x0, y0, x1, y1, size)
}

/// A held window's picture (`area` round its `frame`, at `scale`, `size` pixels): all of it with
/// its shadow, else its frame alone.
pub(crate) fn window_region(
    frame: Rectangle<i32, Logical>,
    area: Rectangle<i32, Logical>,
    scale: f64,
    size: Size<i32, Buffer>,
    shadow: bool,
) -> Option<Region> {
    if shadow {
        return clamp(0, 0, size.w, size.h, size);
    }
    screen_region(area, scale, size, frame)
}

/// `count` × `count` of a held screen's pixels (odd counts center on one), around `at` (global
/// logical), kept inside the picture: none when `at` is off it.
pub(crate) fn pixel_square(
    area: Rectangle<i32, Logical>,
    scale: f64,
    size: Size<i32, Buffer>,
    at: Point<f64, Logical>,
    count: i32,
) -> Option<Region> {
    let x = ((at.x - f64::from(area.loc.x)) * scale).floor() as i32;
    let y = ((at.y - f64::from(area.loc.y)) * scale).floor() as i32;
    if x < 0 || y < 0 || x >= size.w || y >= size.h || count <= 0 {
        return None;
    }
    let count = count.min(size.w).min(size.h);
    let left = (x - count / 2).clamp(0, size.w - count);
    let top = (y - count / 2).clamp(0, size.h - count);
    Some(Rectangle::new((left, top).into(), (count, count).into()))
}

fn clamp(x0: i32, y0: i32, x1: i32, y1: i32, size: Size<i32, Buffer>) -> Option<Region> {
    let (x0, y0) = (x0.clamp(0, size.w), y0.clamp(0, size.h));
    let (x1, y1) = (x1.clamp(0, size.w), y1.clamp(0, size.h));
    (x1 > x0 && y1 > y0).then(|| Rectangle::new((x0, y0).into(), (x1 - x0, y1 - y0).into()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rect(x: i32, y: i32, w: i32, h: i32) -> Rectangle<i32, Logical> {
        Rectangle::new((x, y).into(), (w, h).into())
    }

    fn region(x: i32, y: i32, w: i32, h: i32) -> Option<Region> {
        Some(Rectangle::new((x, y).into(), (w, h).into()))
    }

    #[test]
    fn a_rect_is_read_at_the_screens_pixels() {
        // A second screen at 1.75, 1097 × 686 points: 1920 × 1201 pixels drawn.
        let area = rect(1280, 0, 1097, 686);
        let size = Size::from((1920, 1201));
        assert_eq!(
            screen_region(area, 1.75, size, rect(1380, 40, 200, 100)),
            region(175, 70, 350, 175)
        );
        // Cut to the screen, and never past its picture.
        assert_eq!(
            screen_region(area, 1.75, size, rect(2300, 600, 500, 500)),
            region(1785, 1050, 135, 151)
        );
        assert_eq!(screen_region(area, 1.75, size, rect(0, 0, 100, 100)), None);
    }

    #[test]
    fn a_window_is_read_with_or_without_its_shadow() {
        let frame = rect(100, 100, 400, 300);
        let area = rect(60, 60, 480, 380);
        let size = Size::from((960, 760));
        assert_eq!(
            window_region(frame, area, 2.0, size, true),
            region(0, 0, 960, 760)
        );
        assert_eq!(
            window_region(frame, area, 2.0, size, false),
            region(80, 80, 800, 600)
        );
    }

    #[test]
    fn the_loupe_reads_a_square_round_the_point() {
        let area = rect(0, 0, 100, 100);
        let size = Size::from((200, 200));
        assert_eq!(
            pixel_square(area, 2.0, size, (50.25, 10.0).into(), 9),
            region(96, 16, 9, 9)
        );
        // At a corner it slides in rather than shrinking.
        assert_eq!(
            pixel_square(area, 2.0, size, (0.0, 0.0).into(), 9),
            region(0, 0, 9, 9)
        );
        assert_eq!(pixel_square(area, 2.0, size, (100.0, 5.0).into(), 9), None);
    }
}
