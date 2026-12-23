//! Every event the compositor sends a subscribed connection
//! (docs/compositor-ipc.md, "Events"), one variant each: `{"event": "<name>", ...}`.

use serde::Serialize;

use super::window::{At, Frame, State, Window};
use crate::input::Pointers;

/// What a person did with a window's square (the only control the shell decides).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Control {
    Zoom,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Grab {
    Move,
    Resize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum SuperPhase {
    Tap,
    Hold,
    Chord,
    Up,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum ScreenEdge {
    Left,
    Right,
    Top,
    Bottom,
}

/// The only edge `edges` claims.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Bottom {
    Bottom,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Swipe {
    Swipe,
}

/// A claimed swipe, as it goes.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(tag = "phase", rename_all = "lowercase")]
pub(crate) enum SwipePhase {
    Begin { fingers: u32 },
    Update { dx: f64, dy: f64 },
    End { cancelled: bool },
}

/// A point in a `window-placing` (whole logical pixels).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub(crate) struct Position {
    pub x: i32,
    pub y: i32,
}

/// A new window, before it shows: the shell answers with `place` or `frame`.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Placing {
    pub id: u64,
    pub app_id: String,
    pub title: String,
    pub width: i32,
    pub height: i32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub position: Option<Position>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent: Option<u64>,
    /// Its app's process, when the compositor knows it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pid: Option<i32>,
    /// It asked for full screen already: a `fullscreen` event follows `window-opened`.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub fullscreen: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(
    tag = "event",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
pub(crate) enum Event {
    WindowOpened {
        window: Window,
    },
    /// `frame`: where it last was (on screen, waiting on another Space, or where it
    /// would come back from the Dock; a full-screen window's frame from before).
    WindowClosed {
        id: u64,
        frame: Option<Frame>,
        fullscreen: bool,
    },
    WindowPlacing {
        window: Placing,
    },
    WindowAttention {
        window: u64,
    },
    WindowSpace {
        window: u64,
        space: usize,
    },
    WindowState {
        window: u64,
        state: State,
    },
    Zoom {
        window: u64,
        on: bool,
    },
    WindowControl {
        window: u64,
        control: Control,
        alt: bool,
        double: bool,
    },
    WindowGrab {
        window: u64,
        kind: Grab,
        frame: Frame,
        pointer: At,
    },
    WindowDrop {
        window: u64,
        zone: usize,
        frame: Frame,
    },
    Fullscreen {
        window: u64,
        on: bool,
    },
    Shortcut {
        name: String,
    },
    Binding {
        name: String,
        window: Option<u64>,
        key: String,
        shift: bool,
        ctrl: bool,
        alt: bool,
        #[serde(skip_serializing_if = "Option::is_none")]
        text: Option<String>,
    },
    Super {
        phase: SuperPhase,
    },
    BarsEdge {
        inside: bool,
        #[serde(skip_serializing_if = "Option::is_none")]
        output: Option<String>,
    },
    Edge {
        edge: Bottom,
        inside: bool,
    },
    OutputsChanged,
    GpusChanged,
    /// A touchpad or a mouse was connected or went away.
    Pointers {
        #[serde(flatten)]
        pointers: Pointers,
    },
    SessionChanged,
    Lock {
        locked: bool,
    },
    /// A held screen (`freeze`) let go by itself: its time ran out, the screen locked, the screens
    /// changed, or another hold took its place.
    Thawed {
        id: u64,
        reason: crate::render::frozen::Ending,
    },
    ScreenCapture {
        active: bool,
    },
    /// The backdrop's tone behind one of the shell's glass surfaces (`glass`), `#rrggbb`.
    GlassTone {
        namespace: String,
        tone: String,
    },
    PersonInput {
        window: Option<u64>,
    },
    Overview {
        active: bool,
    },
    OverviewPick {
        window: Option<u64>,
    },
    OverviewKey {
        key: String,
    },
    OverviewDrag {
        window: u64,
        x: f64,
        y: f64,
    },
    OverviewDrop {
        window: u64,
        x: f64,
        y: f64,
    },
    Space {
        current: usize,
        previous: usize,
        count: usize,
        #[serde(skip_serializing_if = "Option::is_none")]
        rows: Option<Vec<super::SpaceRow>>,
        /// The screen whose row changed (none: the shared row, or more than one).
        #[serde(skip_serializing_if = "Option::is_none")]
        screen: Option<String>,
    },
    EdgeHold {
        edge: ScreenEdge,
        output: String,
        window: u64,
        count: u32,
        preview: bool,
    },
    Gesture {
        kind: Swipe,
        #[serde(flatten)]
        phase: SwipePhase,
    },
    Idle {
        seconds: u64,
    },
    Active,
    Wallpaper {
        path: String,
        ok: bool,
        #[serde(skip_serializing_if = "Option::is_none")]
        error: Option<String>,
    },
    WindowIcon {
        window: u64,
        name: Option<String>,
        path: Option<String>,
    },
    Bell {
        window: Option<u64>,
    },
    Selection {
        mime_types: Vec<String>,
        window: Option<u64>,
        #[serde(skip_serializing_if = "std::ops::Not::not")]
        x11: bool,
    },
    Snippet {
        keyword: String,
        window: u64,
    },
    HeldKey {
        name: String,
        down: bool,
        /// Up because another key went down under it (`alone`, `super`).
        #[serde(skip_serializing_if = "Option::is_none")]
        chord: Option<bool>,
        /// Whether the press was a tap, for a key listed with `tapMs`.
        #[serde(skip_serializing_if = "Option::is_none")]
        tap: Option<bool>,
    },
    /// A secondary press on the bare desktop (nothing under the pointer: no
    /// window, no layer surface, no title bar), at `x`, `y` on `output`
    /// (logical, from its top-left). The press goes no further; what it
    /// opens is the shell's.
    DesktopPress {
        output: String,
        x: f64,
        y: f64,
    },
}
