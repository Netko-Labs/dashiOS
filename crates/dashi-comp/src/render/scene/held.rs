//! A held screen (`freeze`, render/frozen/): its still, with the pointer and
//! the overlay layer (the shell's selection) drawn live over it.

use smithay::{
    backend::renderer::{ImportAll, ImportMem, Renderer},
    desktop::layer_map_for_output,
    output::Output,
    utils::{Logical, Rectangle},
    wayland::shell::wlr_layer::Layer,
};

use super::{layers::layer_elements, pointer::cursor_elements};
use crate::{
    render::{DashiElement, frozen::HeldElement, rounded::GlesAccess},
    state::Dashi,
};

/// `output`'s elements while it is held, or none when it is not (or has moved or rescaled since:
/// then it is drawn live until the hold ends, render/frozen/lease.rs).
pub(super) fn held_elements<R>(
    state: &mut Dashi,
    renderer: &mut R,
    output: &Output,
    area: Rectangle<i32, Logical>,
    with_cursor: bool,
) -> Option<Vec<DashiElement<R>>>
where
    R: Renderer + ImportAll + ImportMem + GlesAccess,
    R::TextureId: Clone + Send + 'static,
{
    if state.lock.locked {
        return None;
    }
    let scale = output.current_scale().fractional_scale();
    let held = state.frozen.current.as_ref()?.screen(&output.name())?;
    if held.area != area || held.scale != scale {
        return None;
    }
    let still = HeldElement::new(held.id.clone(), held.texture.clone());
    let mut elements = Vec::new();
    if with_cursor {
        cursor_elements(state, renderer, area, scale.into(), &mut elements);
    }
    let layers = layer_map_for_output(output);
    layer_elements(
        &layers,
        (Layer::Overlay, &[]),
        renderer,
        (0, 0).into(),
        scale.into(),
        &mut elements,
        Some(&mut *state),
    );
    elements.push(DashiElement::Held(still));
    Some(elements)
}
