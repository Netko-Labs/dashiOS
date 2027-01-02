//! A virtual screen (`--backend virtual`): a session with no GPU is pictured like any other.

use std::fs::File;

use serde_json::json;

use super::fixtures::movable_window;
use crate::support::compositor::{Compositor, Ipc};

const SCREEN: (u32, u32) = (1280, 800);

fn start() -> Compositor {
    Compositor::start_with(
        &["--backend", "virtual"],
        &[("DASHI_VIRTUAL_SCREENS", "1280x800@30")],
    )
}

/// The whole screen's picture, RGBA.
fn picture(compositor: &Compositor, ipc: &mut Ipc, name: &str) -> Vec<u8> {
    let path = compositor.dir.path().join(name);
    let answer = ipc.request("capture", json!({ "output": "VIRTUAL-1", "path": path }));
    assert!(answer.get("error").is_none(), "{answer}");
    let mut reader = png::Decoder::new(File::open(&path).unwrap())
        .read_info()
        .unwrap();
    let mut pixels = vec![0; reader.output_buffer_size()];
    let info = reader.next_frame(&mut pixels).unwrap();
    assert_eq!((info.width, info.height), SCREEN);
    assert_eq!(info.color_type, png::ColorType::Rgba);
    pixels
}

fn pixel(picture: &[u8], x: u32, y: u32) -> &[u8] {
    let at = ((y * SCREEN.0 + x) * 4) as usize;
    &picture[at..at + 4]
}

#[test]
fn a_window_on_a_virtual_screen_is_in_its_picture() {
    let compositor = start();
    let mut ipc = compositor.connect();
    let (_client, _) = movable_window(&compositor, &mut ipc, 100, 100);
    let shown = picture(&compositor, &mut ipc, "shown.png");
    // The test window is white at half opacity, over black.
    assert_eq!(pixel(&shown, 260, 220), [0x80, 0x80, 0x80, 0xff]);
    assert_eq!(pixel(&shown, 1200, 700), [0, 0, 0, 0xff]);
}

#[test]
fn a_bad_list_of_screens_ends_it() {
    let mut compositor = Compositor::spawn_with(
        &["--backend", "virtual"],
        &[("DASHI_VIRTUAL_SCREENS", "big")],
    );
    assert!(!compositor.child.wait().unwrap().success());
}
