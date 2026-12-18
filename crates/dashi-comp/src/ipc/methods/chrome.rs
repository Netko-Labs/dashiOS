//! The shell's chrome, its input claims, and its settings (docs/compositor-ipc.md,
//! "Shell chrome and input claims").

use serde::{Deserialize, Serialize};

use super::{Ask, done};
use crate::{
    input::{InputParams, Pointers},
    ipc::protocol::{Coord, Count, Done, Int, Millis, Nothing, Real, Rect},
    keys::{HeldKeysParams, KeyboardParams, Keymap, KeymapParams},
    render::{
        self,
        depth::{WindowRings, WindowStyle},
        glass::{GlassClients, GlassParams, GlassReply, GlassStyleParams, Level},
        titlebar::{UNIFIED_HEIGHT, UNIFIED_MAX},
    },
    state::Dashi,
};

/// The title bar style.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Chrome {
    pub dark: Option<bool>,
    /// Corner radius, 0 to 32 (kept within).
    pub radius: Option<Coord>,
    pub reduce_motion: Option<bool>,
    /// How high a unified window's toolbar strip is, its lights centered in it: 38 to 76 (kept within).
    pub row: Option<Coord>,
    /// Whether a window Dashi frames is resized by its edges (the invisible border around it).
    pub resize: Option<bool>,
}

/// The top-edge band for full-screen menu bars, and whether they show (on `output`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Bars {
    pub top: Option<Coord>,
    pub show: Option<bool>,
    pub output: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Edges {
    pub bottom: Coord,
    pub output: Option<String>,
}

/// Whether the pointer is inside the bottom band now.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Inside {
    pub inside: bool,
}

/// Drag-to-tile zones: resting `dwellMs` in `area` shows `frame`, drawn as `preview` says.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Layout {
    pub zones: Vec<Zone>,
    pub dwell_ms: Option<Count>,
    pub preview: Option<TilePreview>,
}

/// How a tile's preview is drawn (design.html WI-10): a pane of the material `level`,
/// `radius` round, `inset` in from the frame it shows, in logical pixels; with `ghost`,
/// the dragged window's own picture in it (M1).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct TilePreview {
    pub level: Level,
    pub radius: Real<0, 64_000>,
    pub inset: Real<0, 64_000>,
    pub ghost: Option<Ghost>,
}

/// The snap ghost (M1): the window's picture in the slot under a `veil`, ringed in
/// `rim` (`#rrggbb` or `#rrggbbaa`), with the zone's chip at its foot.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Ghost {
    pub veil: String,
    pub rim: String,
}

/// A zone: resting in `area` shows `frame`; its `label` and `keys` are its chip's
/// words ("Left half", "⌃❖←"), the shell's, at most 64 characters each.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Zone {
    pub area: Rect,
    pub frame: Rect,
    pub label: Option<String>,
    pub keys: Option<String>,
}

/// The finger counts the shell claims.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Gestures {
    pub swipe: Vec<Int<0, 10>>,
}

/// Seconds of no input after which `idle` goes out.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Idle {
    pub timeouts: Vec<Millis<{ u32::MAX as i64 }>>,
}

pub(crate) fn chrome(state: &mut Dashi, _: &Ask, params: Chrome) -> Result<Done, String> {
    if let Some(dark) = params.dark {
        state.chrome_style.dark = dark;
    }
    if let Some(radius) = params.radius {
        state.chrome_style.radius = radius.i32().clamp(0, 32);
    }
    if let Some(reduce) = params.reduce_motion {
        state.chrome_style.reduce_motion = reduce;
    }
    if let Some(row) = params.row {
        state.set_chrome_row(row.i32().clamp(UNIFIED_HEIGHT, UNIFIED_MAX));
    }
    if let Some(resize) = params.resize {
        state.chrome_style.resize = resize;
        if !resize {
            // The pointer may be resting on a border that is no longer there.
            state.resize_cursor = None;
        }
    }
    Ok(Done {})
}

/// The panes of frosted glass behind one of the shell's surfaces; whether this compositor frosts.
pub(crate) fn glass(state: &mut Dashi, _: &Ask, params: GlassParams) -> Result<GlassReply, String> {
    state.glass.set(&params)?;
    Ok(GlassReply {
        frosted: state.glass_frosts(),
    })
}

/// How each material looks and how glass is drawn; whether this compositor frosts.
pub(crate) fn glass_style(
    state: &mut Dashi,
    _: &Ask,
    params: GlassStyleParams,
) -> Result<GlassReply, String> {
    state.glass.style = Some(render::glass::style::parse(&params)?);
    state.announce_glass();
    Ok(GlassReply {
        frosted: state.glass_frosts(),
    })
}

/// Which apps get glass.
pub(crate) fn glass_clients(
    state: &mut Dashi,
    _: &Ask,
    params: GlassClients,
) -> Result<Done, String> {
    state.glass.clients.set(&params)?;
    state.announce_glass();
    Ok(Done {})
}

pub(crate) fn window_style(
    state: &mut Dashi,
    _: &Ask,
    params: WindowStyle,
) -> Result<Done, String> {
    state.window_style = render::depth::style::parse(&params)?;
    Ok(Done {})
}

/// The windows ringed whatever has the keyboard (render/depth/rings.rs): the whole list each time.
pub(crate) fn window_rings(
    state: &mut Dashi,
    _: &Ask,
    params: WindowRings,
) -> Result<Done, String> {
    state.window_rings = render::depth::rings::parse(&params)?;
    Ok(Done {})
}

pub(crate) fn keymap(state: &mut Dashi, _: &Ask, params: KeymapParams) -> Result<Done, String> {
    state.keys.keymap = Keymap::parse(&params)?;
    Ok(Done {})
}

pub(crate) fn held_keys(
    state: &mut Dashi,
    _: &Ask,
    params: HeldKeysParams,
) -> Result<Done, String> {
    done(state.keys.held.set(&params))
}

pub(crate) fn bars(state: &mut Dashi, _: &Ask, params: Bars) -> Result<Done, String> {
    let top = params.top.map(|top| top.i32());
    let show = params.show.map(|show| (show, params.output));
    state.set_bars(top, show);
    Ok(Done {})
}

pub(crate) fn edges(state: &mut Dashi, _: &Ask, params: Edges) -> Result<Inside, String> {
    Ok(Inside {
        inside: state.claim_bottom(params.bottom.i32(), params.output),
    })
}

pub(crate) fn layout(state: &mut Dashi, _: &Ask, params: Layout) -> Result<Done, String> {
    done(state.set_zones(&params))
}

pub(crate) fn gestures(state: &mut Dashi, _: &Ask, params: Gestures) -> Result<Done, String> {
    state.claim_swipes(params.swipe.iter().map(|f| f.to::<u32>()).collect());
    Ok(Done {})
}

pub(crate) fn idle(state: &mut Dashi, _: &Ask, params: Idle) -> Result<Done, String> {
    state.set_idle_timeouts(params.timeouts.iter().map(|t| t.to::<u64>()).collect());
    Ok(Done {})
}

pub(crate) fn keyboard(state: &mut Dashi, _: &Ask, params: KeyboardParams) -> Result<Done, String> {
    done(state.set_keyboard(&params))
}

pub(crate) fn input(state: &mut Dashi, _: &Ask, params: InputParams) -> Result<Done, String> {
    done(state.set_input(&params))
}

pub(crate) fn pointers(state: &mut Dashi, _: &Ask, _: Nothing) -> Result<Pointers, String> {
    Ok(state.pointers())
}
