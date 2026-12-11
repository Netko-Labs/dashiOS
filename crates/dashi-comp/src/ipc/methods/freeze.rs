//! `freeze`, `thaw`, `frozen-pixels`, and `capture {frozen}`: the screen held
//! still while the shell selects over it (docs/compositor-ipc.md, "Capture
//! and agents"; render/frozen/, session/hold.rs). The compositor keeps the
//! pictures and reads from them; what is held, when, and what is taken are the
//! shell's.

use std::time::Instant;

use serde::{Deserialize, Serialize};
use smithay::{
    backend::renderer::Texture,
    utils::{Logical, Point},
};

use super::{
    Ask,
    capture::{CaptureParams, save_later},
};
use crate::{
    backend,
    ipc::protocol::{Done, Frame, Int, Millis, Real, WindowId},
    render::{
        capture_file::check_path,
        frozen::{Frozen, pixel_square, screen_region, timeout, window_region},
    },
    state::Dashi,
    wm::valid_frame,
};

const ENDED: &str = "that hold has ended";
/// The most layers a hold leaves out, and the longest name of one.
const MOST_WITHOUT: usize = 32;
const LONGEST_NAME: usize = 128;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct FreezeParams {
    /// Layer surfaces left out of the held screens, by namespace.
    #[serde(default)]
    pub without: Vec<String>,
    pub timeout_ms: Option<Millis<300_000>>,
}

/// A held screen: its name, where it is, and its scale.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct HeldScreenInfo {
    pub name: String,
    pub frame: Frame,
    pub scale: f64,
}

/// A held window: its frame, and the area its picture with its shadow covers.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct HeldWindowInfo {
    pub id: WindowId,
    pub frame: Frame,
    pub shadow: Frame,
}

/// What `freeze` holds: its id, the screens, the windows top first, and the bytes it keeps.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Held {
    pub id: u64,
    pub screens: Vec<HeldScreenInfo>,
    pub windows: Vec<HeldWindowInfo>,
    pub bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct ThawParams {
    pub id: u64,
}

/// `size` × `size` of a held screen's own pixels round a global point (the shell's loupe).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct FrozenPixelsParams {
    pub frozen: u64,
    pub x: Real<-65_536_000, 65_536_000>,
    pub y: Real<-65_536_000, 65_536_000>,
    pub size: Int<1, 31>,
}

/// The pixels, row by row from the top, each `0xRRGGBB`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Pixels {
    pub width: i32,
    pub height: i32,
    pub rgb: Vec<u32>,
}

pub(crate) fn freeze(state: &mut Dashi, ask: &Ask, params: FreezeParams) -> Result<Held, String> {
    if state.lock.locked {
        return Err("the screen is locked".into());
    }
    if params.without.len() > MOST_WITHOUT || params.without.iter().any(|n| n.len() > LONGEST_NAME)
    {
        return Err(format!(
            "`without` names at most {MOST_WITHOUT} layers, each at most {LONGEST_NAME} bytes"
        ));
    }
    let length = timeout(params.timeout_ms.map(Int::to::<u64>))?;
    let (screens, windows) = backend::hold(state, &params.without)?;
    state.frozen.next += 1;
    let frozen = Frozen {
        id: state.frozen.next,
        owner: ask.connection,
        deadline: Instant::now() + length,
        screens,
        windows,
    };
    let held = Held {
        id: frozen.id,
        screens: frozen
            .screens
            .iter()
            .map(|s| HeldScreenInfo {
                name: s.name.clone(),
                frame: s.area.into(),
                scale: s.scale,
            })
            .collect(),
        windows: frozen
            .windows
            .iter()
            .map(|w| HeldWindowInfo {
                id: WindowId(w.id),
                frame: w.frame.into(),
                shadow: w.area.into(),
            })
            .collect(),
        bytes: frozen.bytes(),
    };
    state.start_hold(frozen);
    Ok(held)
}

pub(crate) fn thaw(state: &mut Dashi, _: &Ask, params: ThawParams) -> Result<Done, String> {
    if state
        .frozen
        .current
        .as_ref()
        .is_some_and(|f| f.id == params.id)
    {
        state.end_hold(None);
    }
    Ok(Done {})
}

pub(crate) fn frozen_pixels(
    state: &mut Dashi,
    _: &Ask,
    params: FrozenPixelsParams,
) -> Result<Pixels, String> {
    let frozen = held(state, params.frozen)?;
    let at: Point<f64, Logical> = (params.x.get(), params.y.get()).into();
    let screen = frozen
        .screens
        .iter()
        .find(|s| s.area.to_f64().contains(at))
        .ok_or("that point is on no held screen")?;
    let size = screen.texture.size();
    let region = pixel_square(screen.area, screen.scale, size, at, params.size.to::<i32>())
        .ok_or("that point is on no held screen")?;
    let texture = screen.texture.clone();
    let picture = backend::read_held(state, &texture, region)?;
    let rgb = picture
        .rgba
        .as_chunks::<4>()
        .0
        .iter()
        .map(|p| u32::from(p[0]) << 16 | u32::from(p[1]) << 8 | u32::from(p[2]))
        .collect();
    Ok(Pixels {
        width: picture.width,
        height: picture.height,
        rgb,
    })
}

/// `capture` from hold `params.frozen`: a window as it was (whole; with its shadow when
/// `shadow`), a rect of a screen, or a whole screen, read from the held pictures.
pub(crate) fn capture_held(
    state: &mut Dashi,
    ask: &Ask,
    params: CaptureParams,
) -> Result<(), String> {
    let id = params.frozen.ok_or(ENDED)?;
    let path = check_path(&params.path)?.to_owned();
    if params.cursor {
        return Err("a held screen has no pointer in it: leave `cursor` out".into());
    }
    let frozen = held(state, id)?;
    let (texture, region, area, scale) = if let Some(window) = params.window {
        let held = frozen
            .windows
            .iter()
            .find(|w| w.id == window.0)
            .ok_or_else(|| format!("window {} was not held", window.0))?;
        let size = held.texture.size();
        let region = window_region(held.frame, held.area, held.scale, size, params.shadow)
            .ok_or("nothing to capture there")?;
        let area = if params.shadow { held.area } else { held.frame };
        (held.texture.clone(), region, area, held.scale)
    } else {
        if params.shadow {
            return Err("`shadow` is for a window".into());
        }
        let (screen, rect) = if let Some(rect) = params.rect {
            let rect = valid_frame(
                rect.x.get(),
                rect.y.get(),
                rect.width.get(),
                rect.height.get(),
            )
            .ok_or("`rect` needs x, y, and a positive width and height")?;
            let center = rect.loc.to_f64() + rect.size.to_f64().downscale(2.0).to_point();
            let screen = frozen
                .screens
                .iter()
                .find(|s| s.area.to_f64().contains(center))
                .ok_or("`rect` is not on a held screen")?;
            (
                screen,
                rect.intersection(screen.area)
                    .ok_or("`rect` is not on a held screen")?,
            )
        } else {
            let name = match params.output.clone() {
                Some(name) => name,
                None => state.output_under_pointer().ok_or("no screen")?.name(),
            };
            let screen = frozen
                .screen(&name)
                .ok_or_else(|| format!("screen {name:?} was not held"))?;
            (screen, screen.area)
        };
        let mut size = screen.texture.size();
        // A whole screen is its own pixels, not its size in points scaled back (a pixel over).
        if let Some(drawn) = state
            .space
            .outputs()
            .find(|o| o.name() == screen.name)
            .and_then(crate::outputs::drawn_size)
        {
            size.w = size.w.min(drawn.w);
            size.h = size.h.min(drawn.h);
        }
        let region = screen_region(screen.area, screen.scale, size, rect)
            .ok_or("nothing to capture there")?;
        (screen.texture.clone(), region, rect, screen.scale)
    };
    let mut picture = backend::read_held(state, &texture, region)?;
    if let Some(name) = &params.mask {
        state.apply_mask(state.capture_masks.named(name), area, scale, &mut picture);
    }
    save_later(state, ask, path, picture, scale)
}

/// Hold `id`, while it lasts.
fn held(state: &Dashi, id: u64) -> Result<&Frozen, String> {
    state
        .frozen
        .current
        .as_ref()
        .filter(|f| f.id == id)
        .ok_or_else(|| ENDED.into())
}
