//! The colours a title bar is drawn in: Ristretto's (docs/design.html "Title
//! bars", decisions.md D840).

use crate::render::canvas::Rgba;

/// The colours a bar is drawn in (paint.rs): the card's white (by night
/// Ristretto's card) when active and the window's own ground when not, the title in the
/// text or sub, Ristretto's line under it, and the three shapes (M4, D1192):
/// asleep in ink (the sub) straight on the bar (no pebble since D1450),
/// faint without focus; the one reached lit in error, warning or success under a white
/// glyph. They are @dashios/ui's `RISTRETTO_NEUTRALS` and `WINDOW_LIGHTS`,
/// read by the shell's packages/shell/test/true-black.test.ts, so the two
/// can't drift.
pub(super) struct Palette {
    pub(super) bar: Rgba,
    pub(super) line: Rgba,
    pub(super) text: Rgba,
    pub(super) close: Rgba,
    pub(super) minimize: Rgba,
    pub(super) zoom: Rgba,
    pub(super) idle_light: Rgba,
    pub(super) rest: Rgba,
    pub(super) glyph: Rgba,
}

pub(super) fn palette(dark: bool, active: bool) -> Palette {
    let (close, minimize, zoom, idle_light, line) = if dark {
        (DARK_CLOSE, DARK_MINIMIZE, DARK_ZOOM, DARK_FAINT, DARK_LINE)
    } else {
        (
            LIGHT_CLOSE,
            LIGHT_MINIMIZE,
            LIGHT_ZOOM,
            LIGHT_FAINT,
            LIGHT_LINE,
        )
    };
    let rest = if dark { DARK_REST } else { LIGHT_REST };
    let (bar, text) = match (dark, active) {
        (false, true) => (Rgba::hex(0xffffff), Rgba::hex(0x3d3f56)),
        (false, false) => (Rgba::hex(0xf1f2f6), Rgba::hex(0x62657c)),
        // True black (the shell's TRUE_BLACK): Ristretto's card when
        // focused, the black ground itself when not.
        (true, true) => (Rgba::hex(0x0e0e13), Rgba::hex(0xe4e8f7)),
        (true, false) => (Rgba::hex(0x000000), Rgba::hex(0xa9afc6)),
    };
    Palette {
        bar,
        line,
        text,
        close,
        minimize,
        zoom,
        idle_light,
        rest,
        glyph: GLYPH,
    }
}

/// Red, peach and green, lit when reached: close, minimize, zoom (their
/// Light tones by day, their Dark tones by night; zoom's by night success's
/// deep tone, so its white arrow reads), and faint for a window without focus.
const LIGHT_CLOSE: Rgba = Rgba::hex(0xbc0021);
const LIGHT_MINIMIZE: Rgba = Rgba::hex(0xd56400);
const LIGHT_ZOOM: Rgba = Rgba::hex(0x3fae04);
const LIGHT_FAINT: Rgba = Rgba::hex(0x9a9dae);
const DARK_CLOSE: Rgba = Rgba::hex(0xeb556d);
const DARK_MINIMIZE: Rgba = Rgba::hex(0xff9132);
const DARK_ZOOM: Rgba = Rgba::hex(0x33ab00);
const DARK_FAINT: Rgba = Rgba::hex(0x6e7387);
/// Asleep: the shapes in the sub's ink, straight on the bar or toolbar.
const LIGHT_REST: Rgba = Rgba::hex(0x62657c);
const DARK_REST: Rgba = Rgba::hex(0xa9afc6);
/// The shapes asleep over an app's own ground that neither mode's sub reads
/// on (ink.rs, D1546): milk on a dark or mid one, smoke on a light one
/// (Ristretto's tile faces, `RISTRETTO_GLASS`).
pub(super) const PALE: Rgba = Rgba::hex(0xf4f5f8);
pub(super) const DEEP: Rgba = Rgba::hex(0x1f1f23);
/// The glyph on a lit shape: white (× on close, ↗ on zoom).
const GLYPH: Rgba = Rgba::hex(0xffffff);
/// Ristretto's line: the text at 12 % by day, white at 10 % by night.
const LIGHT_LINE: Rgba = Rgba(0x3d, 0x3f, 0x56, 0x1f);
const DARK_LINE: Rgba = Rgba(0xff, 0xff, 0xff, 0x1a);
