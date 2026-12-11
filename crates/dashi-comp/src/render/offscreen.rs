//! Drawing elements into a texture kept on the GPU, and reading pixels back out of one: a
//! capture (capture.rs) does both at once (`render_offscreen`), a held screen (frozen/) draws
//! now and reads later.

use smithay::{
    backend::{
        allocator::Fourcc,
        renderer::{
            Bind, ExportMem, ImportAll, ImportMem, Offscreen, Renderer, TextureMapping,
            damage::OutputDamageTracker, gles::GlesTexture,
        },
    },
    utils::{Rectangle, Transform},
};

use super::{GlesAccess, capture::Picture};

/// Draw `elements` into a new texture `size` pixels across and read it back; its glass frosted
/// as on screen (decisions.md D714), with textures of its own.
pub(crate) fn render_offscreen<R>(
    renderer: &mut R,
    size: smithay::utils::Size<i32, smithay::utils::Physical>,
    scale: smithay::utils::Scale<f64>,
    elements: &mut [super::DashiElement<R>],
    clear: [f32; 4],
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
    let mut texture = render_texture(renderer, size, scale, elements, clear)?;
    read_texture(
        renderer,
        &mut texture,
        Rectangle::from_size((size.w, size.h).into()),
    )
}

/// Draw `elements` into a new texture `size` pixels across, kept on the GPU (a held screen or
/// window, render/frozen/); its glass frosted as on screen.
pub(crate) fn render_texture<R>(
    renderer: &mut R,
    size: smithay::utils::Size<i32, smithay::utils::Physical>,
    scale: smithay::utils::Scale<f64>,
    elements: &mut [super::DashiElement<R>],
    clear: [f32; 4],
) -> Result<GlesTexture, String>
where
    R: Renderer + ImportAll + ImportMem + GlesAccess + Offscreen<GlesTexture> + Bind<GlesTexture>,
    R::TextureId: Clone + Send + 'static,
{
    if size.w <= 0 || size.h <= 0 || size.w > 16384 || size.h > 16384 {
        return Err("nothing to capture there".into());
    }
    super::glass::frost_capture(renderer, size, scale.x, elements);
    let buffer_size = size.to_logical(1).to_buffer(1, Transform::Normal);
    let mut texture: GlesTexture = renderer
        .create_buffer(Fourcc::Abgr8888, buffer_size)
        .map_err(|error| format!("no offscreen buffer: {error:?}"))?;
    let mut framebuffer = renderer
        .bind(&mut texture)
        .map_err(|error| format!("{error:?}"))?;
    let mut damage = OutputDamageTracker::new(size, scale, Transform::Normal);
    damage
        .render_output(renderer, &mut framebuffer, 0, &*elements, clear)
        .map_err(|error| format!("rendering the capture: {error:?}"))?;
    drop(framebuffer);
    Ok(texture)
}

/// Read `region` (the texture's pixels, from its top-left) of a texture this renderer drew.
pub(crate) fn read_texture<R>(
    renderer: &mut R,
    texture: &mut GlesTexture,
    region: Rectangle<i32, smithay::utils::Buffer>,
) -> Result<Picture, String>
where
    R: Renderer + ExportMem + Bind<GlesTexture>,
{
    if region.size.w <= 0 || region.size.h <= 0 {
        return Err("nothing to capture there".into());
    }
    let framebuffer = renderer
        .bind(texture)
        .map_err(|error| format!("{error:?}"))?;
    let mapping = renderer
        .copy_framebuffer(&framebuffer, region, Fourcc::Abgr8888)
        .map_err(|error| format!("reading the capture back: {error:?}"))?;
    drop(framebuffer);
    // GL stores an offscreen texture bottom-up; the mapping says when it is not.
    let flipped = !mapping.flipped();
    let bytes = renderer
        .map_texture(&mapping)
        .map_err(|error| format!("{error:?}"))?
        .to_vec();
    Ok(Picture {
        width: region.size.w,
        height: region.size.h,
        rgba: straighten(&bytes, region.size.w as usize, flipped),
    })
}

/// Premultiplied, maybe bottom-up rows to straight alpha, top-down.
fn straighten(bytes: &[u8], width: usize, flipped: bool) -> Vec<u8> {
    let stride = width * 4;
    let rows: Vec<&[u8]> = bytes.chunks_exact(stride).collect();
    let ordered: Box<dyn Iterator<Item = &&[u8]>> = if flipped {
        Box::new(rows.iter().rev())
    } else {
        Box::new(rows.iter())
    };
    let mut out = Vec::with_capacity(bytes.len());
    for row in ordered {
        for px in row.as_chunks::<4>().0 {
            let alpha = px[3];
            if alpha == 0 || alpha == 255 {
                out.extend_from_slice(px);
            } else {
                let un = |c: u8| {
                    ((u16::from(c) * 255 + u16::from(alpha) / 2) / u16::from(alpha)).min(255) as u8
                };
                out.extend_from_slice(&[un(px[0]), un(px[1]), un(px[2]), alpha]);
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rows_come_out_top_down_and_straight() {
        // Two rows of one pixel: top red (opaque), bottom half-transparent white (premultiplied).
        let bottom_up = [128, 128, 128, 128, 255, 0, 0, 255];
        assert_eq!(
            straighten(&bottom_up, 1, true),
            vec![255, 0, 0, 255, 255, 255, 255, 128]
        );
        assert_eq!(straighten(&bottom_up, 1, false)[..4], [255, 255, 255, 128]);
    }
}
