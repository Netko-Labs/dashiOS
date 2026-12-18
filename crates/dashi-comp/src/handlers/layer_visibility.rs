//! IPC `layer-visibility`: take a shell surface out of its output's layer
//! map and put it back. An unmapped layer isn't drawn, hit, captured or
//! eligible for focus. Its client can still submit a replacement buffer.

use serde::{Deserialize, Serialize};
use smithay::{
    backend::renderer::utils::with_renderer_surface_state,
    desktop::{LayerSurface, layer_map_for_output},
    output::Output,
    reexports::wayland_server::{Resource, protocol::wl_surface::WlSurface},
    utils::IsAlive,
    wayland::shell::wlr_layer::{ExclusiveZone, Layer, LayerSurface as WlrLayerSurface},
};
use std::{collections::HashMap, time::Duration};

use super::{layer_keyboard, layer_shell};
use crate::{session::trust, state::Dashi};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct LayerVisibility {
    pub namespace: String,
    pub visible: bool,
}

struct Hidden {
    layer: LayerSurface,
    output: Output,
    /// Never put the buffer from the previous showing back on screen.
    replaced: bool,
}

#[derive(Default)]
pub(crate) struct HiddenLayers(HashMap<String, Hidden>);

impl HiddenLayers {
    pub(super) fn drew(&mut self, surface: &WlSurface) {
        for hidden in self.0.values_mut() {
            if hidden.layer.wl_surface() == surface {
                hidden.replaced = true;
            }
        }
    }

    pub(super) fn gone(&mut self, surface: &WlSurface) {
        self.0
            .retain(|_, hidden| hidden.layer.wl_surface() != surface);
    }

    /// A hidden client drawing its next tree still needs its frame callback.
    pub(crate) fn send_frames(&self, output: &Output, elapsed: Duration) {
        for hidden in self.0.values().filter(|hidden| &hidden.output == output) {
            super::surface::prefer_scale(hidden.layer.wl_surface(), output);
            hidden
                .layer
                .send_frame(output, elapsed, None, |_, _| Some(output.clone()));
        }
    }
}

/// An opt-in on the new surface itself. No pending request can outlive
/// its shell and hide a later surface with the same name.
struct StartHidden;

fn can_unmap(layer: &LayerSurface) -> bool {
    matches!(layer.layer(), Layer::Overlay | Layer::Top)
        && !matches!(
            layer.cached_state().exclusive_zone,
            ExclusiveZone::Exclusive(_)
        )
}

impl Dashi {
    fn shell_surface(&self, surface: &WlSurface) -> bool {
        surface
            .client()
            .is_some_and(|client| trust::is_shell_client(&client, &self.shell_pid))
    }

    pub(super) fn new_layer(surface: WlrLayerSurface, namespace: String) -> LayerSurface {
        if let Some(name) = namespace.strip_prefix("hidden:")
            && name.starts_with("dashi.")
        {
            let layer = LayerSurface::new(surface, name.to_owned());
            layer.user_data().insert_if_missing(|| StartHidden);
            return layer;
        }
        LayerSurface::new(surface, namespace)
    }

    /// After the initial configure but before the client can supply its
    /// first buffer or take focus, take the layer out of the output map.
    pub(super) fn start_hidden(&mut self, layer: &LayerSurface, output: &Output) -> bool {
        if layer.user_data().get::<StartHidden>().is_none() {
            return false;
        }
        if !can_unmap(layer)
            || !self.shell_surface(layer.wl_surface())
            || layer.namespace().len() > 64
            || self.hidden_layers.0.contains_key(layer.namespace())
        {
            layer_map_for_output(output).unmap_layer(layer);
            layer.layer_surface().send_close();
        } else {
            self.hide_layer(layer.clone(), output.clone());
        }
        true
    }

    pub(crate) fn layer_visibility(&mut self, params: LayerVisibility) -> Result<(), String> {
        let name = params.namespace;
        if !name.starts_with("dashi.") || name.len() > 64 {
            return Err("layer-visibility: expected a shell namespace (dashi.*)".into());
        }
        if params.visible {
            return self.show_layer(&name);
        }
        if self.hidden_layers.0.contains_key(&name) {
            return Err("layer-visibility: already hidden".into());
        }
        // A namespace alone is not an identity. Never take a layer from
        // another client that happens to have chosen the same name.
        let Some((output, layer)) = self.space.outputs().find_map(|output| {
            let map = layer_map_for_output(output);
            map.layers()
                .find(|layer| {
                    layer.namespace() == name
                        && can_unmap(layer)
                        && self.shell_surface(layer.wl_surface())
                })
                .map(|layer| (output.clone(), layer.clone()))
        }) else {
            return Err("layer-visibility: no such shell surface".into());
        };
        self.hide_layer(layer, output);
        Ok(())
    }

    fn hide_layer(&mut self, layer: LayerSurface, output: Output) {
        layer_map_for_output(&output).unmap_layer(&layer);
        let surface = layer.wl_surface();
        self.layer_motion.gone(&surface.id());
        layer_keyboard::stamp(surface, false);
        if self.has_keyboard(surface) {
            self.return_layer_focus(surface);
        }
        self.hidden_layers.0.insert(
            layer.namespace().to_owned(),
            Hidden {
                layer,
                output,
                replaced: false,
            },
        );
    }

    fn show_layer(&mut self, name: &str) -> Result<(), String> {
        let Some(hidden) = self.hidden_layers.0.get(name) else {
            return Err("layer-visibility: no such hidden surface".into());
        };
        let layer = &hidden.layer;
        if !hidden.replaced
            || !layer.alive()
            || !can_unmap(layer)
            || !with_renderer_surface_state(layer.wl_surface(), |state| state.buffer().is_some())
                .unwrap_or(false)
            || !self.space.outputs().any(|output| output == &hidden.output)
        {
            return Err("layer-visibility: surface not ready on its screen".into());
        }
        layer_map_for_output(&hidden.output)
            .map_layer(layer)
            .map_err(|_| "layer-visibility: surface already mapped")?;
        let surface = layer.wl_surface().clone();
        self.hidden_layers.0.remove(name);
        self.layer_motion.made(surface.id(), name);
        // Same focus order, including the lock screen, as a new layer.
        layer_shell::handle_commit(self, &surface);
        Ok(())
    }
}
