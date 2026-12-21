//! The floors the shell's surfaces name for themselves (`glass-style`'s `floors`; design.html GL-5, decisions.md
//! D1003): a layer surface of the shell, by namespace, whose words and marks need more of the floor than the plain
//! one (a tile's words on its fill, a menu's red row by night) gets its own ink and ratio. The shell works out the
//! ink from what the surface shows (`@dashios/ui`'s `floorFor`); this only range-checks it.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use super::params::{FloorParams, floor};
use super::style::GlassStyleParams;
use crate::ipc::protocol::Real;

/// More surfaces naming their own floor than the shell has.
const MOST_FLOORS: usize = 16;

/// One surface's own floor: the shell's layer surface `namespace` (`dashi.*`), its words of `ink` kept at `ratio`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct NamedFloor {
    pub namespace: String,
    pub ink: String,
    pub ratio: Real<1_000, 21_000>,
}

/// The floors the shell's surfaces named, by namespace (the ink's luminance and the ratio, as `Look::floor`), or why
/// not.
pub(super) fn named_floors(params: &GlassStyleParams) -> Result<HashMap<String, [f32; 2]>, String> {
    let named = params.floors.as_deref().unwrap_or_default();
    if named.len() > MOST_FLOORS {
        return Err(format!("glass-style: at most {MOST_FLOORS} floors"));
    }
    named
        .iter()
        .map(|named| {
            if !named.namespace.starts_with("dashi.") || named.namespace.len() > 64 {
                return Err(
                    "glass-style: a floor's `namespace` must be one of the shell's (dashi.*)"
                        .to_owned(),
                );
            }
            let params = FloorParams {
                ink: named.ink.clone(),
                ratio: named.ratio,
            };
            Ok((named.namespace.clone(), floor(&params)?))
        })
        .collect()
}
