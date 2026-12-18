//! A picture fitted in a box: as large as goes in whole, its shape kept, in the middle. The embed's host never
//! stretches a frame (mirin's docs/metal.md, "Embedded surfaces"), so a film is scaled to the box and the rest of the
//! box is black.

/// Where a picture lies in its box, in the box's pixels.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) struct Fitted {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

/// A film's picture as it is shown: `width` × `height` stored pixels, each `par.0 : par.1` wide to tall.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) struct Picture {
    pub width: u32,
    pub height: u32,
    pub par: (u32, u32),
}

impl Picture {
    /// Its size in square pixels: the stored width times its pixels' shape.
    pub(crate) fn shown(self) -> (u32, u32) {
        let (n, d) = self.par;
        if n == 0 || d == 0 || n == d {
            return (self.width, self.height);
        }
        let width = (u64::from(self.width) * u64::from(n) + u64::from(d) / 2) / u64::from(d);
        (u32::try_from(width).unwrap_or(u32::MAX).max(1), self.height)
    }
}

/// `picture` (in square pixels) in a box `box_width` × `box_height`. None when either has no area.
pub(crate) fn fit(picture: (u32, u32), box_width: u32, box_height: u32) -> Option<Fitted> {
    let (width, height) = picture;
    if width == 0 || height == 0 || box_width == 0 || box_height == 0 {
        return None;
    }
    let (w, h, bw, bh) = (
        u64::from(width),
        u64::from(height),
        u64::from(box_width),
        u64::from(box_height),
    );
    // Wider than the box: bars above and below. Taller: bars at the sides.
    let (fw, fh) = if w * bh >= h * bw {
        (bw, ((h * bw + w / 2) / w).clamp(1, bh))
    } else {
        (((w * bh + h / 2) / h).clamp(1, bw), bh)
    };
    let (fw, fh) = (fw as u32, fh as u32);
    Some(Fitted {
        x: (box_width - fw) / 2,
        y: (box_height - fh) / 2,
        width: fw,
        height: fh,
    })
}

/// A size no wider than `most` for `picture`, its shape kept, both sides even (an encoder's rule) and at least 2.
pub(crate) fn within(picture: (u32, u32), most: u32) -> Option<(u32, u32)> {
    let (width, height) = picture;
    if width == 0 || height == 0 || most < 2 {
        return None;
    }
    let out = width.min(most);
    let tall = (u64::from(height) * u64::from(out) + u64::from(width) / 2) / u64::from(width);
    let even = |side: u64| (u32::try_from(side).unwrap_or(u32::MAX) & !1).max(2);
    Some((even(u64::from(out)), even(tall)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_picture_of_the_boxs_shape_fills_it() {
        assert_eq!(
            fit((1280, 720), 1920, 1080),
            Some(Fitted {
                x: 0,
                y: 0,
                width: 1920,
                height: 1080
            })
        );
        assert_eq!(
            fit((3840, 2160), 1920, 1080),
            Some(Fitted {
                x: 0,
                y: 0,
                width: 1920,
                height: 1080
            })
        );
    }

    #[test]
    fn a_wide_picture_has_bars_above_and_below() {
        // 2.39:1 on a 16:9 screen.
        assert_eq!(
            fit((1912, 800), 1920, 1080),
            Some(Fitted {
                x: 0,
                y: 138,
                width: 1920,
                height: 803
            })
        );
    }

    #[test]
    fn a_narrow_picture_has_bars_at_its_sides() {
        assert_eq!(
            fit((640, 480), 1920, 1080),
            Some(Fitted {
                x: 240,
                y: 0,
                width: 1440,
                height: 1080
            })
        );
        assert_eq!(
            fit((1080, 1920), 1920, 1080),
            Some(Fitted {
                x: 656,
                y: 0,
                width: 608,
                height: 1080
            })
        );
    }

    #[test]
    fn nothing_fits_nothing() {
        assert_eq!(fit((0, 480), 1920, 1080), None);
        assert_eq!(fit((640, 480), 0, 1080), None);
    }

    #[test]
    fn a_sliver_keeps_a_pixel_and_stays_in_the_box() {
        let fitted = fit((10000, 1), 100, 100).unwrap();
        assert_eq!((fitted.width, fitted.height), (100, 1));
        let fitted = fit((u32::MAX, u32::MAX), 1920, 1080).unwrap();
        assert_eq!((fitted.width, fitted.height), (1080, 1080));
    }

    #[test]
    fn pixels_that_are_not_square_widen_the_picture() {
        // A DVD's 720 × 576 at 16:11 is shown 1047 wide.
        assert_eq!(
            Picture {
                width: 720,
                height: 576,
                par: (16, 11)
            }
            .shown(),
            (1047, 576)
        );
        assert_eq!(
            Picture {
                width: 720,
                height: 576,
                par: (1, 1)
            }
            .shown(),
            (720, 576)
        );
        assert_eq!(
            Picture {
                width: 720,
                height: 576,
                par: (0, 0)
            }
            .shown(),
            (720, 576)
        );
    }

    #[test]
    fn a_still_is_no_wider_than_asked_and_even() {
        assert_eq!(within((1920, 1080), 656), Some((656, 368)));
        assert_eq!(within((320, 240), 656), Some((320, 240)));
        assert_eq!(within((1080, 1920), 655), Some((654, 1164)));
        assert_eq!(within((0, 10), 656), None);
    }
}
