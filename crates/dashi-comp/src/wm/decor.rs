//! How each window is framed, and the title bar images that go with it. A
//! window gets dashi-comp's title bar when its decorations are server side
//! (xdg-decoration, or KDE's server-decoration as GTK asks), the traffic
//! lights alone when it also asked for the unified style (dashi-chrome-v1),
//! and nothing when it draws its own. A unified window keeps its lights in
//! full screen: its app keeps their place (`controls`) clear in its toolbar,
//! so without them there would be a gap.

use smithay::{
    reexports::{
        wayland_protocols::xdg::decoration::zv1::server::zxdg_toplevel_decoration_v1::Mode as DecorationMode,
        wayland_server::protocol::wl_surface::WlSurface,
    },
    wayland::shell::xdg::ToplevelSurface,
};

use crate::{
    protocols::{dashi_chrome, server_decoration::kde_framed},
    render::titlebar::{self, Decor, Look, UNIFIED_HEIGHT},
    state::Dashi,
};

/// What the shell sets with `chrome`: Dark Mode for the title bars, the corner radius, Reduce Motion,
/// and how high a unified window's toolbar strip is (its lights centered in it; Text size grows it).
#[derive(Debug, Clone, Copy)]
pub(crate) struct ChromeStyle {
    pub dark: bool,
    pub radius: i32,
    pub reduce_motion: bool,
    pub row: i32,
}

impl Default for ChromeStyle {
    fn default() -> Self {
        Self {
            dark: false,
            radius: 10,
            reduce_motion: false,
            row: UNIFIED_HEIGHT,
        }
    }
}

/// The frame a toplevel asked for: by xdg-decoration if it made one (Qt, Chromium), else by KDE's
/// server-decoration (GTK 3 and 4, for a window without a header bar of its own; D1281, D1284).
fn decor_for(toplevel: &ToplevelSurface, unified: bool) -> Decor {
    let server_side = match toplevel.current_state().decoration_mode {
        Some(mode) => mode == DecorationMode::ServerSide,
        None => kde_framed(toplevel.wl_surface()),
    };
    match (server_side, unified) {
        (false, _) => Decor::None,
        (true, false) => Decor::Standard,
        (true, true) => Decor::Unified,
    }
}

impl Dashi {
    /// After a commit or a style change: the window's framing, as it now stands.
    pub(crate) fn update_decor(&mut self, surface: &WlSurface) {
        let Some(entry) = self.windows.by_surface_mut(surface) else {
            return;
        };
        let Some(toplevel) = entry.window.toplevel().cloned() else {
            return;
        };
        // A sheet hangs from its parent's title bar and has none of its own (wm/sheets.rs).
        let decor = if entry.sheet_of.is_some() {
            Decor::None
        } else {
            decor_for(&toplevel, entry.unified)
        };
        if decor == entry.decor {
            return;
        }
        let was_unified = entry.decor == Decor::Unified;
        entry.decor = decor;
        entry.title_images.clear();
        if was_unified != (decor == Decor::Unified) {
            self.send_controls(surface);
        }
    }

    /// dashi-chrome-v1 `set_style` (or the object's destruction).
    pub(crate) fn set_unified(&mut self, surface: &WlSurface, unified: bool) {
        if let Some(entry) = self.windows.by_surface_mut(surface) {
            entry.unified = unified;
        }
        self.update_decor(surface);
        self.send_controls(surface);
    }

    fn send_controls(&self, surface: &WlSurface) {
        for (_, chrome) in self.chrome_objects.iter().filter(|(s, _)| s == surface) {
            dashi_chrome::send_controls(chrome, self.controls_of(surface));
        }
    }

    /// Where a window's controls are, for its app to keep clear: none unless it is unified.
    fn controls_of(&self, surface: &WlSurface) -> Option<(i32, i32, i32, i32)> {
        let unified = self
            .windows
            .by_surface(surface)
            .is_some_and(|entry| entry.decor == Decor::Unified);
        unified.then_some(titlebar::controls(self.chrome_style.row))
    }

    /// `chrome {row}`: a unified window's toolbar strip is `row` high now (the
    /// shell's Text size). Each unified window's app hears where its lights
    /// are, and they are drawn again there (`refresh_decorations`).
    pub(crate) fn set_chrome_row(&mut self, row: i32) {
        if row == self.chrome_style.row {
            return;
        }
        self.chrome_style.row = row;
        for (surface, chrome) in &self.chrome_objects {
            if let Some(controls) = self.controls_of(surface) {
                dashi_chrome::send_controls(chrome, Some(controls));
            }
        }
    }

    /// Draw again the title bars whose look changed at `scale` (before a
    /// frame is rendered); the frame reads those (`decor_scale`).
    pub(crate) fn refresh_decorations(&mut self, scale: i32) {
        let scale = scale.max(1);
        self.decor_scale = scale;
        let focus = self
            .seat
            .get_keyboard()
            .and_then(|keyboard| keyboard.current_focus());
        let style = self.chrome_style;
        let Dashi { windows, text, .. } = self;
        for entry in windows.entries_mut() {
            // Full screen, a title bar goes but a unified window's lights stay.
            if !entry.decor.drawn(entry.fullscreen.is_some()) {
                entry.title_images.clear();
                continue;
            }
            let surface = super::toplevel_surface(&entry.window);
            let look = Look {
                decor: entry.decor,
                width: entry.window.geometry().size.w,
                title: super::names(&entry.window).1,
                active: focus.is_some() && focus == surface,
                dark: style.dark,
                radius: style.radius,
                scale,
                hover: entry.hover,
                row: style.row,
            };
            if entry
                .title_images
                .get(scale)
                .is_some_and(|image| image.look == look)
            {
                continue;
            }
            let buffer = titlebar::draw(&look, text);
            entry
                .title_images
                .set(scale, titlebar::Image { look, buffer });
        }
    }
}
