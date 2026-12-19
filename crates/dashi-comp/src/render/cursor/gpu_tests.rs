//! Compare the cursor plane's source with the image actually drawn by GLES.
//! In the VM, run the compositor tests with --ignored cursor::gpu_tests.

use smithay::backend::renderer::element::{
    Element, Kind, RenderElement, UnderlyingStorage, memory::MemoryRenderBufferRenderElement,
};

use super::{arrow, contrast::Cache};
use crate::render::{DashiElement, offscreen::render_offscreen, test_renderer};

#[test]
#[ignore = "needs an EGL device"]
fn a_moving_arrow_is_drawn_once_at_the_same_place_and_opacity_on_both_paths() {
    let mut renderer = test_renderer();
    let mut cache = Cache::default();
    let icon = arrow(1);
    for opacity in [0.9, 0.8, 0.7, 0.9] {
        let original = MemoryRenderBufferRenderElement::from_buffer(
            &mut renderer,
            (3.0, 4.0),
            &icon.buffer,
            Some(opacity),
            None,
            None,
            Kind::Cursor,
        )
        .expect("arrow texture");
        let geometry = original.geometry(1.0.into());
        let moving = cache.wrap(&mut renderer, original);
        assert_eq!(moving.geometry(1.0.into()), geometry);
        assert_eq!(moving.kind(), Kind::Cursor);
        let Some(UnderlyingStorage::Memory(plane)) = moving.underlying_storage(&mut renderer)
        else {
            panic!("no cursor plane image");
        };
        let plane = plane.clone();
        let image = render_offscreen(
            &mut renderer,
            (32, 32).into(),
            1.0.into(),
            &mut [DashiElement::MovingIcon(moving)],
            [0.0; 4],
        )
        .expect("cursor on a transparent background");
        let pixels = image.rgba.as_chunks::<4>().0;
        let brightest = pixels.iter().map(|p| p[3]).max().expect("alpha");
        assert!(brightest.abs_diff((255.0 * opacity).round() as u8) <= 1);
        for (i, pixel) in pixels.iter().enumerate() {
            let x = i as i32 % 32 - geometry.loc.x;
            let y = i as i32 / 32 - geometry.loc.y;
            let alpha = if (0..geometry.size.w).contains(&x) && (0..geometry.size.h).contains(&y) {
                plane[((y * geometry.size.w + x) * 4 + 3) as usize]
            } else {
                0
            };
            assert!(pixel[3].abs_diff(alpha) <= 1, "pixel {x}, {y} at {opacity}");
        }
    }
}
