//! Tests for capture.rs.

use super::*;

#[test]
fn a_screen_is_cropped_to_its_own_pixels() {
    // 3 × 2 pixels numbered 0..6; the screen is 2 × 1.
    let rgba = (0u8..6).flat_map(|n| [n, n, n, 255]).collect();
    let picture = Picture {
        width: 3,
        height: 2,
        rgba,
    }
    .cropped(2, 1);
    assert_eq!((picture.width, picture.height), (2, 1));
    assert_eq!(picture.rgba, vec![0, 0, 0, 255, 1, 1, 1, 255]);
    // Never grown.
    let same = picture.cropped(9, 9);
    assert_eq!((same.width, same.height), (2, 1));
}
