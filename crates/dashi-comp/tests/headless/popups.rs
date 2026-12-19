//! A window's menus on two screens of different scales (decisions.md D1805, D1806): a menu opens
//! on the screen it was asked on and stays inside it, and it draws at its window's scale from
//! its first configure and on as the window moves.

use std::time::{Duration, Instant};

use serde_json::json;

use super::fixtures::wait_event;
use crate::support::{
    client::{Client, popup::Popup},
    compositor::{Compositor, Ipc},
};

/// Two screens side by side, the right one (HEADLESS-2, 1280 × 1024) at 1.5 so 853 points wide,
/// and a window placed at `x` (global points): (compositor, ipc, client, window).
fn window_at(x: i64) -> (Compositor, Ipc, Client, u64) {
    let compositor = Compositor::start_with(&[], &[("DASHI_HEADLESS_SCREENS", "2")]);
    let mut ipc = compositor.connect();
    assert_eq!(ipc.request("subscribe", json!({}))["result"], json!({}));
    let scaled = ipc.request("output", json!({ "name": "HEADLESS-2", "scale": 1.5 }));
    assert_eq!(scaled["result"], json!({}));
    let display = ipc.request("session", json!({}))["result"]["waylandDisplay"]
        .as_str()
        .unwrap()
        .to_owned();
    let mut client = Client::open(compositor.dir.path(), &display, "dev.dashi.test", "Menus");
    let id = wait_event(&mut ipc, &mut client, "window-placing")["window"]["id"]
        .as_u64()
        .unwrap();
    ipc.request("place", json!({ "window": id, "x": x, "y": 50 }));
    wait_event(&mut ipc, &mut client, "window-opened");
    (compositor, ipc, client, id)
}

/// Turn the client's loop until the popup's last scale is `scale` (120ths), or fail.
fn hears_scale(client: &mut Client, popup: &Popup, scale: u32) {
    let start = Instant::now();
    while popup.lock().unwrap().scales.last() != Some(&scale) {
        assert!(
            start.elapsed() < Duration::from_secs(5),
            "the popup heard {:?}, not {scale}",
            popup.lock().unwrap().scales
        );
        client.dispatch();
        std::thread::sleep(Duration::from_millis(10));
    }
}

#[test]
fn a_menu_on_the_second_screen_opens_there() {
    // The window from 2020 to 2340: the menu fits where it was asked.
    let (_compositor, _ipc, mut client, _) = window_at(1920 + 100);
    let menu = client.open_popup((50, 40), (200, 100));
    let heard = menu.lock().unwrap();
    assert_eq!(heard.placed, Some((50, 40, 200, 100)));
    // Its surface had no role yet when it asked: the first screen's guess. Then, made a popup
    // and before its first configure, its window's screen's 1.5; it was 1 for good before.
    assert_eq!(heard.scales, vec![120, 180]);
}

#[test]
fn a_menu_at_the_second_screens_edge_flips_inside_it() {
    // The window from 2400 to 2720, the screen's right edge at 2773: 200 points from 2700 do
    // not fit, so the menu flips to end at the point's right edge, still on the second screen.
    let (_compositor, _ipc, mut client, _) = window_at(2400);
    let menu = client.open_popup((300, 40), (200, 100));
    assert_eq!(menu.lock().unwrap().placed, Some((101, 40, 200, 100)));
}

#[test]
fn an_open_menu_follows_its_window_to_the_other_screen() {
    let (_compositor, mut ipc, mut client, id) = window_at(1920 + 100);
    let menu = client.open_popup((50, 40), (200, 100));
    hears_scale(&mut client, &menu, 180);
    let frame = json!({ "window": id, "x": 100, "y": 50, "width": 320, "height": 200 });
    assert_eq!(ipc.request("frame", frame)["result"], json!({}));
    hears_scale(&mut client, &menu, 120);
}
