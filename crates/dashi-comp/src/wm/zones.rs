//! Drag-to-tile (`layout {zones, dwellMs}`): while a window is dragged, the
//! pointer resting in a zone the shell drew (a screen edge, a corner, the
//! menu bar) shows where the window would go; letting go there tells the
//! shell (`window-drop`), which frames it. Where the zones are and what each
//! tiles to is the shell's (arrange.ts). With a ghost (M1) the preview is the
//! dragged window's own picture in its slot, grown out of the window's frame,
//! with the zone's name and keys at its foot (render/scene/ghost.rs).

use std::time::{Duration, Instant};

use smithay::{
    backend::renderer::{
        element::{Id, memory::MemoryRenderBuffer},
        utils::CommitCounter,
    },
    desktop::Window,
    reexports::calloop::timer::{TimeoutAction, Timer},
    utils::{Logical, Physical, Point, Rectangle},
};

use super::windows::WindowId;
use crate::{
    ipc::{
        methods::chrome::{Layout, Zone},
        protocol::Event,
    },
    render::{depth::style::hex, glass::Level},
    state::Dashi,
};

/// A zone as the shell sent it: where resting shows it, its frame, and its chip's words.
pub(crate) struct ZoneSpec {
    pub area: Rectangle<i32, Logical>,
    pub frame: Rectangle<i32, Logical>,
    pub label: Option<String>,
    pub keys: Option<String>,
}

/// How the preview is drawn: a pane (WI-10), and the ghost's colours, straight RGBA.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct PreviewLook {
    pub level: Level,
    pub radius: f64,
    pub inset: f64,
    pub ghost: Option<GhostLook>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct GhostLook {
    pub veil: [f32; 4],
    pub rim: [f32; 4],
}

/// The preview showing: since when, the zone's index, and the dragged window's frame then (the ghost grows from it).
#[derive(Debug, Clone, Copy)]
pub(crate) struct Shown {
    pub at: Instant,
    pub zone: usize,
    pub from: Rectangle<i32, Logical>,
}

/// What the ghost keeps between frames (render/scene/ghost.rs): its rim's id and commit, and its chip.
pub(crate) struct GhostCache {
    pub id: Id,
    pub commit: CommitCounter,
    pub last: Option<(Rectangle<i32, Physical>, [f32; 4])>,
    pub chip: Option<(ChipKey, MemoryRenderBuffer, f64)>,
}

impl Default for GhostCache {
    fn default() -> Self {
        GhostCache {
            id: Id::new(),
            commit: CommitCounter::default(),
            last: None,
            chip: None,
        }
    }
}

/// What a chip shows: its zone, the mode, the scale it is drawn at, the rim's colour (as bits).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct ChipKey {
    pub zone: usize,
    pub dark: bool,
    pub scale: i32,
    pub rim: [u32; 4],
}

#[derive(Default)]
pub(crate) struct Zones {
    pub zones: Vec<ZoneSpec>,
    dwell: Duration,
    /// The zone the pointer is in, and since when.
    current: Option<(usize, Instant)>,
    /// Where the window would go: shown while the pointer rests in a zone.
    pub preview: Option<Rectangle<i32, Logical>>,
    /// How it is drawn, as the shell says (none: an older shell's, a plain wash).
    pub look: Option<PreviewLook>,
    /// The window being dragged, and the preview as it shows (M1).
    pub window: Option<WindowId>,
    pub shown: Option<Shown>,
    pub cache: GhostCache,
}

/// The longest words a zone's chip takes.
const MOST_WORDS: usize = 64;

fn zone_spec(zone: &Zone) -> Option<ZoneSpec> {
    let words = |text: &Option<String>| {
        text.as_ref()
            .map(|text| text.chars().take(MOST_WORDS).collect())
    };
    Some(ZoneSpec {
        area: zone.area.positive()?,
        frame: zone.frame.positive()?,
        label: words(&zone.label),
        keys: words(&zone.keys),
    })
}

impl Dashi {
    /// `layout {zones: [{area, frame, label?, keys?}], dwellMs, preview?}`.
    pub(crate) fn set_zones(&mut self, params: &Layout) -> Result<(), String> {
        let zones = params
            .zones
            .iter()
            .map(zone_spec)
            .collect::<Option<Vec<_>>>()
            .ok_or("each zone needs an area and a frame")?;
        let look = match &params.preview {
            None => None,
            Some(preview) => {
                let ghost = match &preview.ghost {
                    None => None,
                    Some(ghost) => {
                        let colour = |text: &str| {
                            hex(text).ok_or("the ghost's veil and rim are #rrggbb or #rrggbbaa")
                        };
                        Some(GhostLook {
                            veil: colour(&ghost.veil)?,
                            rim: colour(&ghost.rim)?,
                        })
                    }
                };
                Some(PreviewLook {
                    level: preview.level,
                    radius: preview.radius.get(),
                    inset: preview.inset.get(),
                    ghost,
                })
            }
        };
        let dwell = params.dwell_ms.map_or(300, |ms| ms.to::<u64>()).min(5_000);
        let cache = std::mem::take(&mut self.zones.cache);
        self.zones = Zones {
            zones,
            dwell: Duration::from_millis(dwell),
            look,
            cache: GhostCache {
                chip: None,
                ..cache
            },
            ..Zones::default()
        };
        Ok(())
    }

    /// The dragged `window` moved: entering a zone starts its wait, leaving it ends the preview.
    pub(crate) fn drag_moved(&mut self, window: &Window, at: Point<f64, Logical>) {
        self.zones.window = self.windows.by_window(window).map(|entry| entry.id);
        let zone = self
            .zones
            .zones
            .iter()
            .position(|zone| zone.area.to_f64().contains(at));
        if zone == self.zones.current.map(|(index, _)| index) {
            return;
        }
        self.hide_preview();
        if let Some(index) = zone {
            self.zone_wait(index);
        }
    }

    /// The pointer pushed on out through the screen's edge (edge_hold.rs): not
    /// resting, so the zone it is in waits again and shows no preview meanwhile.
    pub(crate) fn drag_pushed(&mut self) {
        if let Some((index, _)) = self.zones.current {
            self.zones.preview = None;
            self.zones.shown = None;
            self.zone_wait(index);
        }
    }

    fn hide_preview(&mut self) {
        self.zones.preview = None;
        self.zones.current = None;
        self.zones.shown = None;
    }

    /// Wait in zone `index` from now; its preview shows if the pointer is still resting there then.
    fn zone_wait(&mut self, index: usize) {
        let since = Instant::now();
        self.zones.current = Some((index, since));
        let _ = self.loop_handle.insert_source(
            Timer::from_duration(self.zones.dwell),
            move |_, _, state| {
                if state.zones.current == Some((index, since)) {
                    state.show_preview(index);
                }
                TimeoutAction::Drop
            },
        );
    }

    /// Zone `index`'s preview shows: the ghost grows from the dragged window's frame (its bar included).
    fn show_preview(&mut self, index: usize) {
        let Some(frame) = self.zones.zones.get(index).map(|zone| zone.frame) else {
            return;
        };
        self.zones.preview = Some(frame);
        let from = self
            .zones
            .window
            .and_then(|id| self.windows.get(id))
            .map(|entry| entry.window.clone())
            .and_then(|window| {
                let at = self.space.element_location(&window)?;
                let bar = self.bar_height(&window);
                let size = window.geometry().size;
                Some(Rectangle::new(
                    Point::from((at.x, at.y - bar)),
                    (size.w, size.h + bar).into(),
                ))
            })
            .unwrap_or(frame);
        self.zones.shown = Some(Shown {
            at: Instant::now(),
            zone: index,
            from,
        });
        // The ghost grows over a few frames: the screens keep looking.
        self.wakes.poke();
    }

    /// The drag ended: over a shown preview, the shell hears which zone it
    /// was let go in (`window-drop`) and frames the window as it decides.
    pub(crate) fn drag_released(&mut self, window: &Window) {
        let preview = self.zones.preview.take();
        let current = self.zones.current.take();
        self.zones.shown = None;
        self.zones.window = None;
        let (Some(frame), Some((zone, _)), Some(id)) = (
            preview,
            current,
            self.windows.by_window(window).map(|e| e.id),
        ) else {
            return;
        };
        self.ipc.emit(Event::WindowDrop {
            window: id,
            zone,
            frame: frame.into(),
        });
    }

    /// The drag ended without a drop (a click, or the window left the screen): no preview, no tile.
    pub(crate) fn drag_cancelled(&mut self) {
        self.hide_preview();
        self.zones.window = None;
    }
}
