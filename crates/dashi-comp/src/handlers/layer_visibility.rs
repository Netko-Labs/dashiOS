//! IPC `layer-visibility`: take a shell overlay out of its output's layer
//! map and put it back. An unmapped layer isn't drawn, hit, captured or
//! eligible for focus. Its client can still submit a replacement buffer.

use serde::{Deserialize, Serialize};
use smithay::{
    desktop::{LayerSurface, layer_map_for_output},
    output::Output,
    reexports::wayland_server::{Resource, protocol::wl_surface::WlSurface},
    utils::IsAlive,
    wayland::shell::wlr_layer::{ExclusiveZone, Layer},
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
            hidden
                .layer
                .send_frame(output, elapsed, None, |_, _| Some(output.clone()));
        }
    }
}

fn overlay(layer: &LayerSurface) -> bool {
    layer.layer() == Layer::Overlay
        && !matches!(
            layer.cached_state().exclusive_zone,
            ExclusiveZone::Exclusive(_)
        )
}

impl Dashi {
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
                        && overlay(layer)
                        && layer
                            .wl_surface()
                            .client()
                            .is_some_and(|client| trust::is_shell_client(&client, &self.shell_pid))
                })
                .map(|layer| (output.clone(), layer.clone()))
        }) else {
            return Err("layer-visibility: no such shell overlay".into());
        };
        layer_map_for_output(&output).unmap_layer(&layer);
        let surface = layer.wl_surface();
        self.layer_motion.gone(&surface.id());
        layer_keyboard::stamp(surface, false);
        if self.has_keyboard(surface) {
            self.return_layer_focus(surface);
        }
        self.hidden_layers.0.insert(
            name,
            Hidden {
                layer,
                output,
                replaced: false,
            },
        );
        Ok(())
    }

    fn show_layer(&mut self, name: &str) -> Result<(), String> {
        let Some(hidden) = self.hidden_layers.0.get(name) else {
            return Err("layer-visibility: no such hidden overlay".into());
        };
        let layer = &hidden.layer;
        if !hidden.replaced
            || !layer.alive()
            || !overlay(layer)
            || !self.space.outputs().any(|output| output == &hidden.output)
        {
            return Err("layer-visibility: overlay not ready on its screen".into());
        }
        layer_map_for_output(&hidden.output)
            .map_layer(layer)
            .map_err(|_| "layer-visibility: overlay already mapped")?;
        let surface = layer.wl_surface().clone();
        self.hidden_layers.0.remove(name);
        self.layer_motion.made(surface.id(), name);
        // Same focus order, including the lock screen, as a new layer.
        layer_shell::handle_commit(self, &surface);
        Ok(())
    }
}
