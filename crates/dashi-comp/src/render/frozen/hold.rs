//! Taking the hold: each screen drawn as it shows (less the layers the shell
//! leaves out), and each shown window drawn alone with its shadow, into
//! textures of their own.

use smithay::{
    backend::renderer::{
        Bind, ImportAll, ImportMem, Offscreen, Renderer, element::Id, gles::GlesTexture,
    },
    desktop::Window,
    utils::{Logical, Rectangle},
};

use super::{HeldScreen, HeldWindow};
use crate::{
    render::{GlesAccess, View, capture, depth, offscreen, scene::view_elements},
    state::Dashi,
};

/// The most room a held window keeps round its frame for its shadow, in points.
const MOST_ROOM: i32 = 256;

/// Every screen as it shows now, without the pointer and without the layers named in `without`.
pub(crate) fn hold_screens<R>(
    state: &mut Dashi,
    renderer: &mut R,
    without: &[String],
) -> Result<Vec<HeldScreen>, String>
where
    R: Renderer + ImportAll + ImportMem + GlesAccess + Offscreen<GlesTexture> + Bind<GlesTexture>,
    R::TextureId: Clone + Send + 'static,
{
    let outputs: Vec<_> = state.space.outputs().cloned().collect();
    let mut held = Vec::with_capacity(outputs.len());
    for output in outputs {
        // A screen that mirrors another stays live: it shows that one's picture.
        if state.mirrors.of(&output).is_some() {
            continue;
        }
        let Some(area) = state.space.output_geometry(&output) else {
            continue;
        };
        let scale = output.current_scale().fractional_scale();
        let view = View {
            area,
            scale: scale.into(),
            output: &output,
            cursor: false,
            only: None,
            decor_scale: None,
            without,
            shadow: false,
            beneath: None,
        };
        let texture = texture_of(state, renderer, &view, crate::backend::BACKGROUND)?;
        held.push(HeldScreen {
            name: output.name(),
            area,
            scale,
            texture,
            id: Id::new(),
        });
    }
    if held.is_empty() {
        return Err("no screen to hold".into());
    }
    Ok(held)
}

/// Every window shown now, top first, each whole and alone, with room round it for its shadow.
/// One that can't be drawn is left out.
pub(crate) fn hold_windows<R>(state: &mut Dashi, renderer: &mut R) -> Vec<HeldWindow>
where
    R: Renderer + ImportAll + ImportMem + GlesAccess + Offscreen<GlesTexture> + Bind<GlesTexture>,
    R::TextureId: Clone + Send + 'static,
{
    let room = (depth::reach(&state.window_style).ceil() as i32).clamp(0, MOST_ROOM);
    let shown: Vec<Window> = state.space.elements().rev().cloned().collect();
    let mut held = Vec::with_capacity(shown.len());
    for window in shown {
        let Some(id) = state
            .windows
            .by_window(&window)
            .filter(|entry| entry.announced)
            .map(|entry| entry.id)
        else {
            continue;
        };
        let Ok((frame, output)) = capture::window_area(state, &window) else {
            continue;
        };
        let scale = output.current_scale().fractional_scale();
        let area = Rectangle::<i32, Logical>::new(
            (frame.loc.x - room, frame.loc.y - room).into(),
            (frame.size.w + 2 * room, frame.size.h + 2 * room).into(),
        );
        let view = View {
            area,
            scale: scale.into(),
            output: &output,
            cursor: false,
            only: Some(window),
            decor_scale: None,
            without: &[],
            shadow: true,
            beneath: None,
        };
        match texture_of(state, renderer, &view, [0.0; 4]) {
            Ok(texture) => held.push(HeldWindow {
                id,
                frame,
                area,
                scale,
                texture,
            }),
            Err(error) => tracing::debug!(%error, id, "a window left out of the hold"),
        }
    }
    held
}

fn texture_of<R>(
    state: &mut Dashi,
    renderer: &mut R,
    view: &View<'_>,
    clear: [f32; 4],
) -> Result<GlesTexture, String>
where
    R: Renderer + ImportAll + ImportMem + GlesAccess + Offscreen<GlesTexture> + Bind<GlesTexture>,
    R::TextureId: Clone + Send + 'static,
{
    let size = view
        .area
        .size
        .to_f64()
        .to_physical(view.scale)
        .to_i32_round();
    let mut elements = view_elements(state, renderer, view);
    offscreen::render_texture(renderer, size, view.scale, &mut elements, clear)
}
