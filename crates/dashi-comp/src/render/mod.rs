//! What the compositor draws, as render elements per output, and the images
//! it draws itself (title bars, cursors, text).

pub(crate) mod canvas;
pub(crate) mod capture;
pub(crate) mod capture_file;
pub(crate) mod cursor;
pub(crate) mod depth;
mod drawn;
pub(crate) mod frozen;
pub(crate) mod glass;
// Agents (0.4.0, secrets): what their pictures blank.
pub(crate) mod mask;
mod mask_cover;
mod mask_params;
mod mirror;
pub(crate) mod offscreen;
#[cfg(test)]
mod precision;
pub(crate) mod present;
pub(crate) mod rounded;
mod scene;
pub(crate) mod text;
pub(crate) mod thumbnails;
pub(crate) mod titlebar;
mod windows;

use smithay::backend::renderer::{
    ImportAll, ImportMem,
    element::{
        memory::MemoryRenderBufferRenderElement, solid::SolidColorRenderElement,
        surface::WaylandSurfaceRenderElement, utils::RescaleRenderElement,
    },
};

pub(crate) use rounded::GlesAccess;
pub(crate) use scene::{View, output_elements};

smithay::backend::renderer::element::render_elements! {
    /// Everything on a screen: client surfaces, and images the compositor drew.
    pub(crate) DashiElement<R> where R: ImportAll + ImportMem + GlesAccess;
    Surface=WaylandSurfaceRenderElement<R>,
    /// A window's main surface with rounded bottom corners (under a title bar).
    Rounded=rounded::RoundedElement<R>,
    /// A window's shadow, edge, or ring (depth/).
    Depth=depth::DepthElement,
    Memory=MemoryRenderBufferRenderElement<R>,
    MovingIcon=cursor::MovingCursor<MemoryRenderBufferRenderElement<R>>,
    MovingSurface=cursor::MovingCursor<WaylandSurfaceRenderElement<R>>,
    /// A window drawn small (the overview, a flight to the Dock).
    Scaled=RescaleRenderElement<WaylandSurfaceRenderElement<R>>,
    /// A window's main surface drawn small, its corners rounded.
    ScaledRounded=RescaleRenderElement<rounded::RoundedElement<R>>,
    /// A pane of frosted glass behind a shell surface (glass/).
    Glass=glass::GlassElement,
    /// A plain shape (where a dragged window would tile).
    Solid=SolidColorRenderElement,
    /// A piece of a live picture the shell placed (thumbnails/): a window's surface,
    ThumbSurface=thumbnails::Thumb<WaylandSurfaceRenderElement<R>>,
    /// or a title bar or wallpaper in it.
    ThumbMemory=thumbnails::Thumb<MemoryRenderBufferRenderElement<R>>,
    /// A held screen's picture (`freeze`, frozen/).
    Held=frozen::HeldElement,
}

#[cfg(test)]
fn test_renderer() -> smithay::backend::renderer::gles::GlesRenderer {
    use smithay::backend::{
        egl::{EGLContext, EGLDevice, EGLDisplay},
        renderer::gles::GlesRenderer,
    };
    // The first device EGL can open: a GPU, or Mesa's software one.
    EGLDevice::enumerate()
        .expect("EGL devices")
        .find_map(|device| {
            // SAFETY: the display is used on this thread only, for the test's life.
            let display = unsafe { EGLDisplay::new(device) }.ok()?;
            let context = EGLContext::new(&display).ok()?;
            // SAFETY: the context is current on this thread only.
            unsafe { GlesRenderer::new(context) }.ok()
        })
        .expect("an EGL device that renders")
}
