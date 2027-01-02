//! The backend in use, and what is asked of whichever it is: buffers to
//! import, pictures to render offscreen, VTs, modes and input settings.

use smithay::{backend::allocator::dmabuf::Dmabuf, wayland::dmabuf::ImportNotifier};

use super::{udev, virtual_screen, winit};
use smithay::backend::renderer::gles::{GlesRenderer, GlesTexture};

use crate::{
    render::{
        View,
        capture::{Picture, render_mirror, render_view},
        frozen::{HeldScreen, HeldWindow, Region, hold_screens, hold_windows},
        offscreen::read_texture,
    },
    state::Dashi,
};

/// True black behind everything until the shell names a wallpaper (design.html, "Dark is true black").
pub(crate) const BACKGROUND: [f32; 4] = [0.0, 0.0, 0.0, 1.0];

/// The backend in use, owned by the compositor's state.
#[derive(Default)]
pub(crate) enum Backend {
    /// Before a backend is up.
    #[default]
    None,
    Winit(Box<winit::WinitData>),
    Udev(Box<udev::UdevData>),
    Virtual(Box<virtual_screen::VirtualData>),
    Headless,
}

impl Backend {
    /// Switch to virtual terminal `vt` (Ctrl+Alt+F1…F12): only a session on a seat of its own can.
    pub(crate) fn change_vt(&mut self, vt: u32) {
        match self {
            Backend::Udev(data) => data.change_vt(vt),
            Backend::Winit(_) | Backend::Virtual(_) | Backend::Headless | Backend::None => {
                tracing::debug!(vt, "not switching VTs: this compositor does not own a seat");
            }
        }
    }

    /// `gamma`: the screens' tint (None: none).
    pub(crate) fn set_gamma(&mut self, tint: Option<[f64; 3]>) {
        if let Backend::Udev(data) = self {
            data.set_gamma(tint);
        }
    }

    /// A screen's mode (Displays). Only screens the compositor drives have modes to choose.
    pub(crate) fn set_mode(
        &mut self,
        output: &smithay::output::Output,
        mode: smithay::output::Mode,
    ) -> Result<(), String> {
        match self {
            Backend::Udev(data) => data.set_mode(output, mode),
            Backend::Virtual(_) | Backend::Headless => Ok(()),
            Backend::Winit(_) | Backend::None => Err("the nested window keeps its own size".into()),
        }
    }

    /// What a screen can do with variable refresh rate, where the backend knows.
    pub(crate) fn vrr_report(&self, output: &smithay::output::Output) -> Option<udev::VrrReport> {
        match self {
            Backend::Udev(data) => data.vrr_report(output),
            _ => None,
        }
    }

    /// Configure the pointer devices (libinput) with the shell's settings.
    pub(crate) fn apply_input(&mut self, settings: &crate::input::settings::InputSettings) {
        if let Backend::Udev(data) = self {
            data.apply_input(settings);
        }
    }

    /// Which kinds of pointer device are connected; none outside a seat of dashi-comp's own.
    pub(crate) fn pointers(&self) -> crate::input::Pointers {
        match self {
            Backend::Udev(data) => data.pointers(),
            _ => crate::input::Pointers::default(),
        }
    }

    /// A screen on or off (Displays).
    pub(crate) fn set_enabled(&mut self, output: &smithay::output::Output, enabled: bool) {
        if let Backend::Udev(data) = self {
            data.set_enabled(output, enabled);
        }
    }
}

/// Import a client's GPU buffer into the renderer and tell the client
/// whether it can be drawn. On a seat of its own, one only a sleeping GPU
/// can read wakes it, and the answer waits for that (udev/imports.rs).
pub(crate) fn import_dmabuf(state: &mut Dashi, dmabuf: Dmabuf, notifier: ImportNotifier) {
    let imported = match &mut state.backend {
        Backend::Winit(data) => data.import_dmabuf(&dmabuf),
        Backend::Udev(_) => return udev::import_dmabuf(state, dmabuf, notifier),
        Backend::Virtual(_) | Backend::None | Backend::Headless => false,
    };
    if imported {
        let _ = notifier.successful::<Dashi>();
    } else {
        notifier.failed();
    }
}

/// A screen that mirrors another, offscreen as it shows now (`capture {output}`).
pub(crate) fn capture_mirror(
    state: &mut Dashi,
    output: &smithay::output::Output,
    cursor: bool,
) -> Result<Picture, String> {
    let mut backend = std::mem::take(&mut state.backend);
    let result = match &mut backend {
        Backend::Winit(data) => render_mirror(state, data.renderer(), output, cursor),
        Backend::Virtual(data) => render_mirror(state, data.renderer(), output, cursor),
        Backend::Udev(data) => {
            data.with_renderer(|renderer| render_mirror(state, renderer, output, cursor))
        }
        Backend::Headless | Backend::None => Err("nothing renders here (headless)".into()),
    };
    state.backend = backend;
    result
}

/// Hold every screen (less the layers in `without`) and every shown window, as textures
/// (`freeze`, render/frozen/).
pub(crate) fn hold(
    state: &mut Dashi,
    without: &[String],
) -> Result<(Vec<HeldScreen>, Vec<HeldWindow>), String> {
    let mut backend = std::mem::take(&mut state.backend);
    let result = match &mut backend {
        Backend::Winit(data) => hold_with(state, data.renderer(), without),
        Backend::Virtual(data) => hold_with(state, data.renderer(), without),
        Backend::Udev(data) => data.with_renderer(|renderer| {
            let screens = hold_screens(state, renderer, without)?;
            Ok((screens, hold_windows(state, renderer)))
        }),
        Backend::Headless | Backend::None => Err("nothing renders here (headless)".into()),
    };
    state.backend = backend;
    result
}

fn hold_with(
    state: &mut Dashi,
    renderer: &mut GlesRenderer,
    without: &[String],
) -> Result<(Vec<HeldScreen>, Vec<HeldWindow>), String> {
    let screens = hold_screens(state, renderer, without)?;
    Ok((screens, hold_windows(state, renderer)))
}

/// Read `region` of a held picture back (`capture {frozen}`).
pub(crate) fn read_held(
    state: &mut Dashi,
    texture: &GlesTexture,
    region: Region,
) -> Result<Picture, String> {
    let mut texture = texture.clone();
    match &mut state.backend {
        Backend::Winit(data) => read_texture(data.renderer(), &mut texture, region),
        Backend::Virtual(data) => read_texture(data.renderer(), &mut texture, region),
        Backend::Udev(data) => {
            data.with_renderer(|renderer| read_texture(renderer, &mut texture, region))
        }
        Backend::Headless | Backend::None => Err("nothing renders here (headless)".into()),
    }
}

/// Render `view` offscreen with the backend's renderer (`capture`).
pub(crate) fn capture(state: &mut Dashi, view: &View<'_>) -> Result<Picture, String> {
    let mut backend = std::mem::take(&mut state.backend);
    let result = match &mut backend {
        Backend::Winit(data) => render_view(state, data.renderer(), view),
        Backend::Virtual(data) => render_view(state, data.renderer(), view),
        Backend::Udev(data) => data.with_renderer(|renderer| render_view(state, renderer, view)),
        Backend::Headless | Backend::None => Err("nothing renders here (headless)".into()),
    };
    state.backend = backend;
    result
}
