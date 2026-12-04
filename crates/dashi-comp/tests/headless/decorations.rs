//! Who draws a window's title bar: dashi-comp for a window that asks for its frame, by KDE's
//! server-decoration protocol (GTK 3 and 4, for a window without a header bar of its own; spoken
//! from Dashi's own definition, D1284) or by xdg-decoration (Qt), the app for one that says it
//! draws its own (M4, D1281, D1283).

use serde_json::json;

use super::fixtures::{wait_event, window_named};
use crate::support::{
    client::Client,
    compositor::{Compositor, Ipc},
};

type Open = fn(&std::path::Path, &str, &str, &str, bool) -> Client;

fn wayland_display(ipc: &mut Ipc) -> String {
    ipc.request("session", json!({}))["result"]["waylandDisplay"]
        .as_str()
        .unwrap()
        .to_owned()
}

/// Two windows that ask by `open`, one for the frame and one to draw their own: their title bars.
fn title_bars(open: Open) -> (serde_json::Value, serde_json::Value) {
    let compositor = Compositor::start(&[]);
    let mut ipc: Ipc = compositor.connect();
    assert_eq!(ipc.request("subscribe", json!({}))["result"], json!({}));
    let display = wayland_display(&mut ipc);
    let mut opened = Vec::new();
    for (title, framed, x) in [("Framed", true, 100), ("Own", false, 600)] {
        let mut client = open(
            compositor.dir.path(),
            &display,
            "dev.dashi.test",
            title,
            framed,
        );
        let id = wait_event(&mut ipc, &mut client, "window-placing")["window"]["id"]
            .as_u64()
            .unwrap();
        ipc.request("place", json!({ "window": id, "x": x, "y": 80 }));
        wait_event(&mut ipc, &mut client, "window-opened");
        opened.push((client, id));
    }
    (
        window_named(&mut ipc, opened[0].1)["titleBar"].clone(),
        window_named(&mut ipc, opened[1].1)["titleBar"].clone(),
    )
}

#[test]
fn a_window_that_asks_by_kdes_protocol_wears_the_frame_and_one_that_draws_its_own_does_not() {
    let (framed, own) = title_bars(Client::open_kde);
    assert_eq!(framed, 28, "the frame's bar, as GTK asks for it");
    assert_eq!(own, 0, "it draws its own");
}

/// GTK asks for the frame only when the default it hears as it binds is the frame (Server, 2).
#[test]
fn a_window_that_asks_by_kdes_protocol_hears_the_frame_as_the_default_and_its_mode_back() {
    let compositor = Compositor::start(&[]);
    let mut ipc: Ipc = compositor.connect();
    let display = wayland_display(&mut ipc);
    for (framed, mode) in [(true, 2), (false, 1)] {
        let (_window, heard) = Client::open_kde_heard(
            compositor.dir.path(),
            &display,
            "dev.dashi.test",
            "Heard",
            framed,
        );
        assert_eq!(
            *heard.lock().unwrap(),
            [("default_mode", 2), ("mode", 2), ("mode", mode)],
            "the default, a new decoration's mode, then the one it asked for"
        );
    }
}

#[test]
fn a_window_that_asks_by_xdg_decoration_as_qt_does_wears_the_frame() {
    let (framed, own) = title_bars(Client::open_xdg_decorated);
    assert_eq!(framed, 28, "the frame's bar, as Qt asks for it");
    assert_eq!(own, 0, "it draws its own");
}
