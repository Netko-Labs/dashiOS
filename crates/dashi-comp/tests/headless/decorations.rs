//! Who draws a window's title bar: dashi-comp for a window that asks for its frame by KDE's
//! server-decoration protocol (GTK 3 and 4, for a window without a header bar of its own), the
//! app for one that says it draws its own (M4, D1281).

use serde_json::json;

use super::fixtures::{wait_event, window_named};
use crate::support::{client::Client, compositor::Compositor};

#[test]
fn a_window_that_asks_by_kdes_protocol_wears_the_frame_and_one_that_draws_its_own_does_not() {
    let compositor = Compositor::start(&[]);
    let mut ipc = compositor.connect();
    assert_eq!(ipc.request("subscribe", json!({}))["result"], json!({}));
    let display = ipc.request("session", json!({}))["result"]["waylandDisplay"]
        .as_str()
        .unwrap()
        .to_owned();
    let mut opened = Vec::new();
    for (title, framed, x) in [("Framed", true, 100), ("Own", false, 600)] {
        let mut client = Client::open_kde(
            compositor.dir.path(),
            &display,
            "dev.dashi.gtk",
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
    let framed = window_named(&mut ipc, opened[0].1);
    assert_eq!(framed["titleBar"], 28, "the frame's bar: {framed}");
    let own = window_named(&mut ipc, opened[1].1);
    assert_eq!(own["titleBar"], 0, "it draws its own: {own}");
}
