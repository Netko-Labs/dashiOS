//! Params and replies of the Spaces, the overview and live pictures
//! (docs/compositor-ipc.md, "Spaces and overview", "Live pictures"), and of
//! the wallpaper.

use serde::{Deserialize, Serialize};

use super::{Coord, Count, Int, Real, Rect};
use crate::wallpaper::Mode;

/// `space-previews`'s params: pictures of Spaces drawn on `output`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SpacePreviews {
    pub output: String,
    pub rects: Vec<PreviewRect>,
}

/// One Space's picture: as screen `screen` (default the `output`) shows it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct PreviewRect {
    pub space: Int<0, { crate::wm::MAX_SPACES as i64 - 1 }>,
    pub x: Coord,
    pub y: Coord,
    pub w: Coord,
    pub h: Coord,
    pub screen: Option<String>,
}

/// `window-thumbnails`'s params.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct WindowThumbnails {
    pub rects: Vec<ThumbnailRect>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct ThumbnailRect {
    pub window: Int<0, { i64::MAX }>,
    pub x: Coord,
    pub y: Coord,
    pub w: Coord,
    pub h: Coord,
}

/// `overview`'s params: `windows` (the plan) opens it or lays it out again;
/// without, it closes over `duration` ms.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct OverviewParams {
    pub windows: Option<Vec<Placed>>,
    pub duration: Option<Count>,
}

/// Where a window goes in the overview.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Placed {
    pub id: Int<0, { i64::MAX }>,
    pub rect: Rect,
}

/// How many Spaces there are and which shows (`spaces`, `space-switch`,
/// `space-remove`, `space-layout`); `space-add` also says the new one's index.
/// `current` is what the screen the pointer is on shows; `rows`, each screen's
/// own (or the one every screen shares), is new in 0.20: an older shell reads
/// `count` and `current` alone.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SpacesAnswer {
    pub count: usize,
    pub current: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub space: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rows: Option<Vec<SpaceRow>>,
}

/// One row of Spaces: the screen it is on (an output's name; null: every screen's, the shared
/// row), its Spaces in order, and the one it shows.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SpaceRow {
    pub screen: Option<String>,
    pub spaces: Vec<usize>,
    pub current: usize,
}

impl SpacesAnswer {
    pub(crate) fn new(count: usize, current: usize, rows: Vec<SpaceRow>) -> Self {
        Self {
            count,
            current,
            space: None,
            rows: Some(rows),
        }
    }
}

/// `wallpaper`'s params (the shell's src/wallpaper/catalog.ts
/// `WallpaperRequest`, or `{paused}`).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct WallpaperParams {
    pub paused: Option<bool>,
    pub mode: Option<Mode>,
    pub path: Option<String>,
    /// How much of a picture's light is taken away, 0 to 0.9 (the shell's photo by night: 0.2).
    pub dim: Option<Real<0, 900>>,
    /// The animation whose opening frame is the requested print.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub motion: Option<dashi_yuzu::Print>,
    pub video: Option<String>,
}
