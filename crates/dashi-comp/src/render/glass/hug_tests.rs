use smithay::{
    backend::renderer::gles::GlesRenderer, reexports::wayland_server::backend::ObjectId,
};

use super::*;
use crate::render::glass::style::Look;

type Elements = Vec<DashiElement<GlesRenderer>>;

fn rect(x: i32, y: i32, w: i32, h: i32) -> Rectangle<i32, Physical> {
    Rectangle::new((x, y).into(), (w, h).into())
}

/// The menu bar's pane at 1.75: the screen's width, 49 px tall, a 1 px hairline.
fn bar(owner: Owner) -> GlassElement {
    let look = Look {
        keel: (0.875, [0.0, 0.0, 0.0, 0.1]),
        ..Look::plain(0.0, 31.5)
    };
    let key = PaneKey { owner, index: 0 };
    GlassElement::new(key, rect(0, 0, 1920, 49), look, 1.0)
}

fn panes(elements: &Elements) -> Vec<&GlassElement> {
    elements
        .iter()
        .filter_map(|element| match element {
            DashiElement::Glass(pane) => Some(pane),
            _ => None,
        })
        .collect()
}

#[test]
fn a_maximized_window_takes_the_bars_glass_into_its_top_corners() {
    let owner = Owner::Surface(ObjectId::null());
    let mut elements: Elements = vec![DashiElement::Glass(bar(owner.clone()))];
    // The window from the bar's bottom edge to the screen's, corners 12 pt round at 1.75.
    assert!(hug_corners(&mut elements, rect(0, 49, 1920, 1151), 21.0));
    let panes = panes(&elements);
    assert_eq!(panes.len(), 3);
    // The bar's hairline runs between the corners only.
    assert_eq!(panes[0].bend.keel_span, Some((21, 1899)));
    // Two R × R panes of the bar's own, just behind it, so they share its blur (group.rs).
    let (left, right) = (panes[1], panes[2]);
    assert_eq!(left.geometry, rect(0, 49, 21, 21));
    assert_eq!(right.geometry, rect(1899, 49, 21, 21));
    assert!([left, right].iter().all(|pane| pane.key.owner == owner));
    assert!([left, right].iter().all(|pane| pane.look == panes[0].look));
    assert_eq!(left.bend.hug, Some(((21.0, 70.0).into(), 21.0)));
    assert_eq!(right.bend.hug, Some(((1899.0, 70.0).into(), 21.0)));
    // They draw nothing past themselves, and the window shows through inside the arc.
    assert_eq!(left.keel(), 0);
    assert_eq!(left.outer(), left.geometry);
    let run = |i: usize| Some(crate::render::glass::group::Sharing::of(panes[i]));
    assert_eq!(crate::render::glass::group::run_start(2, run), 0);
}

#[test]
fn a_fractional_radius_takes_whole_pixels() {
    let mut elements: Elements = vec![DashiElement::Glass(bar(Owner::Surface(ObjectId::null())))];
    assert!(hug_corners(&mut elements, rect(0, 49, 1920, 1151), 17.5));
    let panes = panes(&elements);
    assert_eq!(panes[1].geometry, rect(0, 49, 18, 18));
    assert_eq!(panes[2].geometry, rect(1902, 49, 18, 18));
    assert_eq!(panes[0].bend.keel_span, Some((18, 1902)));
}

#[test]
fn a_window_away_from_the_bar_is_left_as_it_is() {
    let owner = Owner::Surface(ObjectId::null());
    for window in [
        // Below the bar (a window not maximized), narrower than the bar's pane allows, or wider.
        rect(0, 60, 1920, 1140),
        rect(-10, 49, 1940, 1151),
    ] {
        let mut elements: Elements = vec![DashiElement::Glass(bar(owner.clone()))];
        assert!(!hug_corners(&mut elements, window, 21.0));
        assert_eq!(panes(&elements).len(), 1);
        assert_eq!(panes(&elements)[0].bend, Bend::default());
    }
    // The shell's own panes (IPC) and a pane still fading in are not the bar's glass.
    let mut shell: Elements = vec![DashiElement::Glass(bar(Owner::Shell("dashi.x".into())))];
    assert!(!hug_corners(&mut shell, rect(0, 49, 1920, 1151), 21.0));
    let mut fading = bar(owner);
    fading.alpha = 0.5;
    let mut elements: Elements = vec![DashiElement::Glass(fading)];
    assert!(!hug_corners(&mut elements, rect(0, 49, 1920, 1151), 21.0));
}
