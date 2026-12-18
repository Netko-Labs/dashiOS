//! A held screen (`freeze`, docs/compositor-ipc.md "Capture and agents"):
//! every screen's last frame and every shown window's own picture, kept as
//! textures while the shell's selection runs over them. A held screen is
//! drawn under the live overlay layer and the pointer instead of the live
//! scene (render/scene.rs), and `capture {frozen}` reads its pictures from the
//! held textures, so what is taken is exactly what was shown. Which screens,
//! when, and what to take are the shell's; this keeps the pictures and lets
//! go of them on `thaw`, on its timeout, when the shell's connection drops,
//! when the screen locks, or when the screens change (lease.rs).

mod element;
mod hold;
mod lease;
mod read;

use smithay::{
    backend::renderer::{element::Id, gles::GlesTexture},
    utils::{Logical, Rectangle},
};

pub(crate) use element::HeldElement;
pub(crate) use hold::{hold_screens, hold_windows};
pub(crate) use lease::{Ending, Watch, ending, timeout};
pub(crate) use read::{Region, pixel_square, screen_region, window_region};

use crate::{ipc::ConnectionId, wm::WindowId};

/// One screen as it was: its place, its scale, and its picture at its own pixels.
pub(crate) struct HeldScreen {
    pub name: String,
    pub area: Rectangle<i32, Logical>,
    pub scale: f64,
    pub texture: GlesTexture,
    /// The held picture's element id: the same every frame, so nothing under it is redrawn.
    pub id: Id,
}

/// One window as it was, whole even where another covered it: its picture
/// reaches past its frame by its shadow's room (`area`), at its screen's scale.
pub(crate) struct HeldWindow {
    pub id: WindowId,
    pub frame: Rectangle<i32, Logical>,
    pub area: Rectangle<i32, Logical>,
    pub scale: f64,
    pub texture: GlesTexture,
}

/// The hold: whose it is, until when, and what it keeps.
pub(crate) struct Frozen {
    pub id: u64,
    pub owner: ConnectionId,
    pub deadline: std::time::Instant,
    pub screens: Vec<HeldScreen>,
    /// Top first.
    pub windows: Vec<HeldWindow>,
}

impl Frozen {
    pub(crate) fn screen(&self, name: &str) -> Option<&HeldScreen> {
        self.screens.iter().find(|screen| screen.name == name)
    }

    /// The bytes it keeps on the GPU (four a pixel).
    pub(crate) fn bytes(&self) -> u64 {
        let size = |area: Rectangle<i32, Logical>, scale: f64| {
            let w = (f64::from(area.size.w) * scale).round() as u64;
            let h = (f64::from(area.size.h) * scale).round() as u64;
            w * h * 4
        };
        self.screens
            .iter()
            .map(|s| size(s.area, s.scale))
            .sum::<u64>()
            + self
                .windows
                .iter()
                .map(|w| size(w.area, w.scale))
                .sum::<u64>()
    }
}

/// The compositor's hold, if any, and the next id to give.
#[derive(Default)]
pub(crate) struct Holds {
    pub current: Option<Frozen>,
    pub next: u64,
}
