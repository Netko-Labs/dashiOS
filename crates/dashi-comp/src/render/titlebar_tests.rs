//! The title bar's geometry: presses, sizes, full screen.

use super::{paint::shape, *};

/// The part at (x, y) of a 600 px window's chrome, its toolbar strip the standard 38.
fn at(x: f64, y: f64, decor: Decor) -> Option<Part> {
    part_at(x, y, 600, decor, UNIFIED_HEIGHT)
}

#[test]
fn presses_find_the_lights_then_the_bar() {
    assert_eq!(at(20.0, 14.0, Decor::Standard), Some(Part::Close));
    assert_eq!(at(40.0, 14.0, Decor::Standard), Some(Part::Minimize));
    assert_eq!(at(60.0, 15.0, Decor::Standard), Some(Part::Zoom));
    assert_eq!(at(300.0, 10.0, Decor::Standard), Some(Part::Bar));
    assert_eq!(
        at(300.0, 30.0, Decor::Standard),
        None,
        "below the bar is the window"
    );
    assert_eq!(at(20.0, 19.0, Decor::Unified), Some(Part::Close));
    assert_eq!(
        at(20.0, 10.0, Decor::Unified),
        None,
        "lined up with a 38 px toolbar"
    );
    assert_eq!(
        at(300.0, 10.0, Decor::Unified),
        None,
        "a unified window's top is the app's"
    );
    assert_eq!(at(20.0, 14.0, Decor::None), None);
}

#[test]
fn a_full_screen_window_has_no_title_bar_to_press() {
    let full = |decor: Decor| decor.pressed(true);
    assert_eq!(at(20.0, 14.0, full(Decor::Standard)), None);
    assert_eq!(at(300.0, 10.0, full(Decor::Standard)), None);
    // A unified window keeps its lights there, where its app leaves them room.
    assert_eq!(at(20.0, 19.0, full(Decor::Unified)), Some(Part::Close));
}

#[test]
fn only_standard_windows_have_a_bar() {
    assert_eq!(Decor::Standard.bar_height(), BAR_HEIGHT);
    assert_eq!(Decor::Unified.bar_height(), 0);
    assert_eq!(Decor::None.bar_height(), 0);
}

#[test]
fn a_unified_window_keeps_its_lights_in_full_screen() {
    assert!(Decor::Unified.drawn(true), "no gap where the lights were");
    assert!(Decor::Unified.drawn(false));
    assert!(!Decor::Standard.drawn(true), "edge to edge, no bar");
    assert!(Decor::Standard.drawn(false));
    assert!(!Decor::None.drawn(true));
    assert!(!Decor::None.drawn(false));
}

#[test]
fn the_lights_image_covers_what_the_app_keeps_clear() {
    let (_, _, width, height) = controls(UNIFIED_HEIGHT);
    assert_eq!(
        Decor::Unified.image_size(1200, UNIFIED_HEIGHT),
        Size::from((width, height))
    );
    assert_eq!(
        Decor::Standard.image_size(600, UNIFIED_HEIGHT),
        Size::from((600, BAR_HEIGHT))
    );
    // Every light sits inside it, so it shrinks with the window whole.
    for (index, part) in [Part::Close, Part::Minimize, Part::Zoom]
        .into_iter()
        .enumerate()
    {
        let (w, h, _) = shape(part);
        let cx = FIRST_LIGHT_X + LIGHT_STEP * index as f32;
        assert!(cx + w * HOVER_SCALE / 2.0 <= width as f32);
        assert!(h * HOVER_SCALE <= height as f32);
    }
}

#[test]
fn the_lights_follow_a_toolbar_grown_with_text_size() {
    // Largest: the app's toolbar is 57 (38 × 1.5), and the lights sit on its center line.
    let row = 57;
    assert_eq!(controls(row), (0, 0, CONTROLS_WIDTH, row));
    assert_eq!(
        Decor::Unified.image_size(1200, row),
        Size::from((CONTROLS_WIDTH, row))
    );
    assert_eq!(
        part_at(20.0, 28.5, 600, Decor::Unified, row),
        Some(Part::Close)
    );
    assert_eq!(
        part_at(20.0, 19.0, 600, Decor::Unified, row),
        None,
        "no longer where a 38 px toolbar's center was"
    );
    // A title bar keeps its height: only the unified strip grows.
    assert_eq!(
        part_at(20.0, 14.0, 600, Decor::Standard, row),
        Some(Part::Close)
    );
    assert_eq!(
        Decor::Standard.image_size(600, row),
        Size::from((600, BAR_HEIGHT))
    );
}
