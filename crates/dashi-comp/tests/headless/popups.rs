//! Menus in an app on two screens. All coordinates the client hears are relative to the parent.

use serde_json::json;

use super::fixtures::movable_window;
use crate::support::compositor::Compositor;

#[test]
fn context_menu_and_submenu_follow_their_anchor_on_a_second_screen() {
    let compositor = Compositor::start_with(&[], &[("DASHI_HEADLESS_SCREENS", "2")]);
    let mut ipc = compositor.connect();
    let (mut client, _) = movable_window(&compositor, &mut ipc, 2050, 100);
    let menu = client.menu(None, 50, 60);
    assert_eq!(menu.at(), (50, 61));
    let submenu = client.menu(Some(&menu), 115, 30);
    assert_eq!(submenu.at(), (115, 31));
}

#[test]
fn a_menu_can_switch_screens_within_one_window() {
    let compositor = Compositor::start_with(&[], &[("DASHI_HEADLESS_SCREENS", "2")]);
    let mut ipc = compositor.connect();
    let (mut client, _) = movable_window(&compositor, &mut ipc, 1700, 90);
    let menu = client.menu(None, 210, 70);
    assert_eq!(menu.at(), (100, 71), "slides left to fit the first screen");
    client.reposition(&menu, 260, 50);
    assert_eq!(
        menu.at(),
        (260, 51),
        "the anchor moved onto the second screen"
    );
    let submenu = client.menu(Some(&menu), 80, 30);
    assert_eq!(submenu.at(), (80, 31), "the anchor is relative to the menu");
}

#[test]
fn a_scaled_screen_above_and_to_the_left_uses_logical_bounds() {
    let compositor = Compositor::start_with(&[], &[("DASHI_HEADLESS_SCREENS", "2")]);
    let mut ipc = compositor.connect();
    let arrangement = json!({"outputs": [
        {"name": "HEADLESS-1", "position": {"x": 0, "y": 0}},
        {"name": "HEADLESS-2", "position": {"x": -1024, "y": -180}, "scale": 1.25}
    ]});
    assert_eq!(
        ipc.request("outputs-config", arrangement)["result"],
        json!({})
    );
    let (mut client, _) = movable_window(&compositor, &mut ipc, -300, -100);
    let menu = client.menu(None, 250, 60);
    assert_eq!(menu.at(), (180, 61), "stays within the right edge at x = 0");
}

#[test]
fn last_row_of_a_screen_flips_above_instead_of_opening_below_on_another() {
    let compositor = Compositor::start_with(&[], &[("DASHI_HEADLESS_SCREENS", "2")]);
    let mut ipc = compositor.connect();
    let arrangement = json!({"outputs": [
        {"name": "HEADLESS-1", "position": {"x": 0, "y": 0}},
        {"name": "HEADLESS-2", "position": {"x": 0, "y": 1080}}
    ]});
    assert_eq!(
        ipc.request("outputs-config", arrangement)["result"],
        json!({})
    );
    let (mut client, _) = movable_window(&compositor, &mut ipc, 200, 970);
    let menu = client.menu(None, 50, 109);
    assert_eq!(menu.at(), (50, 29));
    client.reposition(&menu, 50, 110);
    assert_eq!(menu.at(), (50, 111));
}

#[test]
fn anchor_in_a_gap_uses_the_visible_part_of_the_window() {
    let compositor = Compositor::start_with(&[], &[("DASHI_HEADLESS_SCREENS", "2")]);
    let mut ipc = compositor.connect();
    let arrangement = json!({"outputs": [
        {"name": "HEADLESS-1", "position": {"x": 0, "y": 0}},
        {"name": "HEADLESS-2", "position": {"x": 2020, "y": 0}}
    ]});
    assert_eq!(
        ipc.request("outputs-config", arrangement)["result"],
        json!({})
    );
    let (mut client, _) = movable_window(&compositor, &mut ipc, 1900, 200);
    let menu = client.menu(None, 90, 70);
    assert_eq!(menu.at(), (120, 71));
}
