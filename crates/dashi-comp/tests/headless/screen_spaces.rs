//! Each screen with its own Spaces (decisions.md D1640 to D1645), on two headless screens side
//! by side (1920 wide, then 1280): split and joined live, one screen switching alone, an
//! activation sliding only its window's screen, a window that crosses joining the Space there,
//! and a screen that goes (mirrored) lending its row until it is back.

use std::time::{Duration, Instant};

use serde_json::{Value, json};

use super::fixtures::{wait_event, window_named};
use crate::support::{
    client::Client,
    compositor::{Compositor, Ipc},
};

const LEFT: &str = "HEADLESS-1";
const RIGHT: &str = "HEADLESS-2";

/// Two screens, Reduce Motion (a switch is at once), a window on each: (compositor, ipc, clients, left, right).
fn two_screens() -> (Compositor, Ipc, Vec<Client>, u64, u64) {
    let compositor = Compositor::start_with(&[], &[("DASHI_HEADLESS_SCREENS", "2")]);
    let mut ipc = compositor.connect();
    assert_eq!(ipc.request("subscribe", json!({}))["result"], json!({}));
    ipc.request("chrome", json!({ "reduceMotion": true }));
    let display = ipc.request("session", json!({}))["result"]["waylandDisplay"]
        .as_str()
        .unwrap()
        .to_owned();
    let mut clients = Vec::new();
    let mut ids = Vec::new();
    for x in [100, 1920 + 100] {
        let mut client = Client::open(compositor.dir.path(), &display, "dev.dashi.test", "Two");
        let id = wait_event(&mut ipc, &mut client, "window-placing")["window"]["id"]
            .as_u64()
            .unwrap();
        ipc.request("place", json!({ "window": id, "x": x, "y": 50 }));
        wait_event(&mut ipc, &mut client, "window-opened");
        clients.push(client);
        ids.push(id);
    }
    (compositor, ipc, clients, ids[0], ids[1])
}

fn split(ipc: &mut Ipc) -> Value {
    let spaces = json!([{ "from": [0], "screen": LEFT }, { "from": [0], "screen": RIGHT }]);
    ipc.request("space-layout", json!({ "spaces": spaces }))["result"].clone()
}

fn shown(ipc: &mut Ipc, id: u64) -> bool {
    !window_named(ipc, id)["frame"].is_null()
}

#[test]
fn each_screen_switches_alone_and_the_rows_join_again() {
    let (_compositor, mut ipc, mut clients, left, right) = two_screens();
    assert_eq!(
        ipc.request("spaces", json!({}))["result"]["rows"],
        json!([{ "screen": null, "spaces": [0], "current": 0 }]),
        "one shared row, as an older shell knows it"
    );

    // Split: a row each, each window on its own screen's.
    let answer = split(&mut ipc);
    assert_eq!(
        answer["rows"],
        json!([
            { "screen": LEFT, "spaces": [0], "current": 0 },
            { "screen": RIGHT, "spaces": [1], "current": 1 }
        ])
    );
    assert_eq!(window_named(&mut ipc, left)["space"], 0);
    assert_eq!(window_named(&mut ipc, right)["space"], 1);
    assert!(shown(&mut ipc, left) && shown(&mut ipc, right));

    // A Desktop on the left screen's row; switching there leaves the right screen as it is.
    let added = ipc.request("space-add", json!({ "screen": LEFT, "at": 1 }))["result"].clone();
    assert_eq!(added["space"], 1);
    assert_eq!(window_named(&mut ipc, right)["space"], 2, "renumbered");
    ipc.events.clear();
    ipc.request("space-switch", json!({ "space": 1 }));
    let event = wait_event(&mut ipc, &mut clients[0], "space");
    assert_eq!(event["screen"], LEFT);
    assert!(!shown(&mut ipc, left), "the left screen moved on");
    assert!(shown(&mut ipc, right), "the right screen did not move");

    // Activating the left window slides its own screen back, and only it.
    ipc.request("focus", json!({ "window": left }));
    let rows = ipc.request("spaces", json!({}))["result"]["rows"].clone();
    assert_eq!(
        (rows[0]["current"].clone(), rows[1]["current"].clone()),
        (json!(0), json!(2))
    );
    assert!(shown(&mut ipc, left) && shown(&mut ipc, right));

    // The right window put on the left screen joins the Space showing there.
    ipc.events.clear();
    ipc.request("place", json!({ "window": right, "x": 400, "y": 80 }));
    let moved = wait_event(&mut ipc, &mut clients[1], "window-space");
    assert_eq!(
        moved,
        json!({ "event": "window-space", "window": right, "space": 0 })
    );

    // Sent to the other screen's Desktop, it goes over to that screen.
    ipc.request("space-move", json!({ "window": right, "space": 2 }));
    let frame = window_named(&mut ipc, right)["frame"].clone();
    assert!(
        frame["x"].as_i64().unwrap() >= 1920,
        "on the right screen: {frame}"
    );

    // Joined: one shared row, Desktop by Desktop; every window keeps its screen.
    let spaces = json!([{ "from": [0, 2], "screen": null }, { "from": [1], "screen": null }]);
    let answer = ipc.request("space-layout", json!({ "spaces": spaces }))["result"].clone();
    assert_eq!(
        answer["rows"],
        json!([{ "screen": null, "spaces": [0, 1], "current": 0 }])
    );
    assert!(shown(&mut ipc, left) && shown(&mut ipc, right));
    assert_eq!(window_named(&mut ipc, right)["space"], 0);
    assert!(
        ipc.request(
            "space-layout",
            json!({ "spaces": [{ "from": [0], "screen": null }] })
        )["error"]
            .is_string(),
        "every Space goes somewhere"
    );
}

/// The rows follow the screens at the end of the compositor's turn, so a question on the heels
/// of `mirror` may come first: ask until they do.
fn rows_become(ipc: &mut Ipc, expected: &Value) {
    let start = Instant::now();
    loop {
        let rows = ipc.request("spaces", json!({}))["result"]["rows"].clone();
        if rows == *expected {
            return;
        }
        assert!(
            start.elapsed() < Duration::from_secs(5),
            "rows stayed {rows}"
        );
    }
}

#[test]
fn a_screen_that_goes_lends_its_row_and_takes_it_back() {
    let (_compositor, mut ipc, _clients, left, right) = two_screens();
    split(&mut ipc);
    ipc.request("space-add", json!({ "screen": RIGHT }));
    // The right screen mirrors the left: it is out of the space, as if unplugged.
    assert_eq!(
        ipc.request("mirror", json!({ "output": RIGHT, "source": LEFT }))["result"],
        json!({})
    );
    rows_become(
        &mut ipc,
        &json!([{ "screen": LEFT, "spaces": [0, 1, 2], "current": 0 }]),
    );
    assert!(shown(&mut ipc, left));
    assert!(
        !shown(&mut ipc, right),
        "its Desktop waits in the left screen's row"
    );
    assert_eq!(
        window_named(&mut ipc, right)["space"],
        1,
        "with the Desktop it was on"
    );

    // Back: its row and the Desktop it showed come home.
    ipc.request("mirror", json!({ "output": RIGHT, "source": null }));
    rows_become(
        &mut ipc,
        &json!([
            { "screen": LEFT, "spaces": [0], "current": 0 },
            { "screen": RIGHT, "spaces": [1, 2], "current": 1 }
        ]),
    );
    assert!(shown(&mut ipc, left) && shown(&mut ipc, right));
}
