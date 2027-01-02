//! Screens nobody has plugged in: a whole session (agents' machines, containers) with no GPU,
//! no seat and no window to draw in.
//!
//! Nothing is painted as the session runs: a screen's turn (turn.rs) works out what changed, for
//! the clients' frame callbacks, and stops there. Pixels are made when one is asked for
//! (`capture`, screen copying), on the CPU by Mesa's llvmpipe. An idle session costs next to no
//! CPU, where the nested backend in an X server without vsync draws as fast as it can.

mod sizes;
mod turn;

use std::time::Duration;

use smithay::{
    backend::{
        egl::{EGLContext, EGLDevice, EGLDisplay},
        renderer::{damage::OutputDamageTracker, gles::GlesRenderer},
    },
    output::{Output, PhysicalProperties, Subpixel},
    reexports::calloop::RegistrationToken,
    utils::Transform,
};

use super::Backend;
use crate::{state::Dashi, wakes::Quiet};

pub(crate) use turn::wake_screens;

pub(crate) struct VirtualData {
    renderer: GlesRenderer,
    screens: Vec<Screen>,
}

struct Screen {
    output: Output,
    damage: OutputDamageTracker,
    quiet: Quiet,
    asleep: bool,
    /// The timer of its next turn.
    next: Option<RegistrationToken>,
    /// Frames its clients were told of.
    frames: u64,
}

impl VirtualData {
    pub(crate) fn renderer(&mut self) -> &mut GlesRenderer {
        &mut self.renderer
    }
}

pub(crate) fn init(state: &mut Dashi) -> Result<(), Box<dyn std::error::Error>> {
    let modes = sizes::screens(std::env::var("DASHI_VIRTUAL_SCREENS").ok().as_deref())?;
    let renderer = software_renderer()?;
    let mut screens = Vec::new();
    let mut x = 0;
    for (index, mode) in modes.into_iter().enumerate() {
        let output = Output::new(
            format!("VIRTUAL-{}", index + 1),
            PhysicalProperties {
                size: (0, 0).into(),
                subpixel: Subpixel::Unknown,
                make: "Dashi".into(),
                model: "Virtual".into(),
            },
        );
        let _global = output.create_global::<Dashi>(&state.display_handle);
        output.change_current_state(
            Some(mode),
            Some(Transform::Normal),
            None,
            Some((x, 0).into()),
        );
        output.set_preferred(mode);
        state.space.map_output(&output, (x, 0));
        x += mode.size.w;
        screens.push(Screen {
            damage: OutputDamageTracker::from_output(&output),
            output,
            quiet: Quiet::default(),
            asleep: false,
            next: None,
            frames: 0,
        });
    }
    let count = screens.len();
    state.backend = Backend::Virtual(Box::new(VirtualData { renderer, screens }));
    for index in 0..count {
        turn::schedule(state, index, Duration::ZERO);
    }
    Ok(())
}

/// A renderer on the CPU. Never a GPU, even where there is one: a virtual screen's session
/// behaves the same on every machine, and wakes no card.
fn software_renderer() -> Result<GlesRenderer, Box<dyn std::error::Error>> {
    let device = EGLDevice::enumerate()?
        .find(EGLDevice::is_software)
        .ok_or("no software renderer (Mesa's llvmpipe, mesa-dri-drivers) for a virtual screen")?;
    // SAFETY: the display is used on the compositor's one thread only, for its whole life.
    let display = unsafe { EGLDisplay::new(device) }?;
    let context = EGLContext::new(&display)?;
    // SAFETY: the context is made current on the compositor's one thread only.
    Ok(unsafe { GlesRenderer::new(context) }?)
}
