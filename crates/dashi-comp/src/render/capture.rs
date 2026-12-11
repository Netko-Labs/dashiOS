//! `capture`: a screen, a rectangle of it, or one window, rendered offscreen
//! the way it is shown and saved as a PNG for the shell (⇧❖3, ⇧❖4, an agent's
//! look at the screen). Only the session's own client may ask
//! (ipc/table.rs); the file must be new, absolute, and end in `.png`.

use smithay::backend::renderer::{
    Bind, ExportMem, ImportAll, ImportMem, Offscreen, Renderer, gles::GlesTexture,
};

use super::{
    GlesAccess,
    offscreen::render_offscreen,
    scene::{View, view_elements},
};
use crate::state::Dashi;

/// Pixels, straight RGBA, row by row from the top.
pub(crate) struct Picture {
    pub width: i32,
    pub height: i32,
    pub rgba: Vec<u8>,
}

impl Picture {
    /// Its top-left `width` × `height` (no more than it has): a whole
    /// screen's picture at the screen's own pixels, where its size in points
    /// rounded up and scaled back came out a pixel over (1098 × 686 points at
    /// 1.75 are 1922 × 1201 pixels of a 1920 × 1200 screen).
    pub(crate) fn cropped(self, width: i32, height: i32) -> Picture {
        let (w, h) = (width.min(self.width), height.min(self.height));
        if w == self.width && h == self.height || w <= 0 || h <= 0 {
            return self;
        }
        let (from, to) = (self.width as usize * 4, w as usize * 4);
        let rgba = self
            .rgba
            .chunks_exact(from)
            .take(h as usize)
            .flat_map(|row| &row[..to])
            .copied()
            .collect();
        Picture {
            width: w,
            height: h,
            rgba,
        }
    }
}

/// Render `view` offscreen and read it back.
pub(crate) fn render_view<R>(
    state: &mut Dashi,
    renderer: &mut R,
    view: &View<'_>,
) -> Result<Picture, String>
where
    R: Renderer
        + ImportAll
        + ImportMem
        + GlesAccess
        + ExportMem
        + Offscreen<GlesTexture>
        + Bind<GlesTexture>,
    R::TextureId: Clone + Send + 'static,
{
    let size = view
        .area
        .size
        .to_f64()
        .to_physical(view.scale)
        .to_i32_round();
    let mut elements = view_elements(state, renderer, view);
    let clear = if view.only.is_some() {
        [0.0; 4]
    } else {
        crate::backend::BACKGROUND
    };
    render_offscreen(renderer, size, view.scale, &mut elements, clear)
}

/// A screen that mirrors another, as it shows now (its source's picture and
/// the bars), at its own pixels.
pub(crate) fn render_mirror<R>(
    state: &mut Dashi,
    renderer: &mut R,
    output: &smithay::output::Output,
    cursor: bool,
) -> Result<Picture, String>
where
    R: Renderer
        + ImportAll
        + ImportMem
        + GlesAccess
        + ExportMem
        + Offscreen<GlesTexture>
        + Bind<GlesTexture>,
    R::TextureId: Clone + Send + 'static,
{
    let size = crate::outputs::drawn_size(output).ok_or("that screen has no mode")?;
    let mut elements = super::output_elements(state, renderer, output, cursor);
    // Its scale is the picture's while it mirrors (render/mirror.rs).
    let scale = output.current_scale().fractional_scale();
    render_offscreen(
        renderer,
        size,
        scale.into(),
        &mut elements,
        crate::backend::BACKGROUND,
    )
}

/// Copy `picture` into a client's shm buffer (Xrgb8888 or Argb8888, which is
/// B, G, R, A in memory); false when the buffer does not fit it.
pub(crate) fn copy_to_shm(
    picture: &Picture,
    buffer: &smithay::reexports::wayland_server::protocol::wl_buffer::WlBuffer,
) -> bool {
    use smithay::{
        reexports::wayland_server::protocol::wl_shm, wayland::shm::with_buffer_contents_mut,
    };
    let copied = with_buffer_contents_mut(buffer, |ptr, len, info| {
        let (w, h, stride) = (info.width, info.height, info.stride);
        if w != picture.width
            || h != picture.height
            || info.format != wl_shm::Format::Xrgb8888 && info.format != wl_shm::Format::Argb8888
            || w <= 0
            || h <= 0
            || stride < w * 4
        {
            return false;
        }
        let needed = (info.offset + stride * (h - 1) + w * 4) as usize;
        if needed > len {
            return false;
        }
        // SAFETY: the pool is mapped for `len` bytes and only written within `needed`.
        let pool = unsafe { std::slice::from_raw_parts_mut(ptr, len) };
        for y in 0..h as usize {
            let row = info.offset as usize + y * stride as usize;
            for x in 0..w as usize {
                let src = (y * w as usize + x) * 4;
                let rgba = &picture.rgba[src..src + 4];
                pool[row + x * 4..row + x * 4 + 4]
                    .copy_from_slice(&[rgba[2], rgba[1], rgba[0], rgba[3]]);
            }
        }
        true
    });
    matches!(copied, Ok(true))
}

/// Where a window is (its outer frame) and the screen whose scale it is drawn at.
pub(crate) fn window_area(
    state: &Dashi,
    window: &smithay::desktop::Window,
) -> Result<
    (
        smithay::utils::Rectangle<i32, smithay::utils::Logical>,
        smithay::output::Output,
    ),
    String,
> {
    // On a Space that does not show, it is pictured where it waits there.
    let frame = crate::wm::frame_of(state, window)
        .or_else(|| crate::wm::away_frame(state, window))
        .ok_or("that window is not on screen")?;
    let center = frame.loc.to_f64() + frame.size.to_f64().downscale(2.0).to_point();
    let output = state
        .space
        .output_under(center)
        .next()
        .or_else(|| state.space.outputs().next())
        .cloned()
        .ok_or("no screen")?;
    Ok((frame, output))
}

#[cfg(test)]
#[path = "capture_tests.rs"]
mod tests;
