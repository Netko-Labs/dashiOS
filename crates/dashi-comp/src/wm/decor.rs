//! How each window is framed, and the title bar images that go with it. A
//! window gets dashi-comp's title bar when its decorations are server side
//! (xdg-decoration, or KDE's server-decoration as GTK asks), the traffic
//! lights alone when it also asked for the unified style (dashi-chrome-v1),
//! and nothing when it draws its own. A unified window keeps its lights in
//! full screen: its app keeps their place (`controls`) clear in its toolbar,
//! so without them there would be a gap.

use std::time::{Duration, Instant};

use smithay::{
    reexports::{
        wayland_protocols::xdg::decoration::zv1::server::zxdg_toplevel_decoration_v1::Mode as DecorationMode,
        wayland_server::protocol::wl_surface::WlSurface,
    },
    wayland::shell::xdg::ToplevelSurface,
};

use crate::{
    protocols::{dashi_chrome, server_decoration::kde_framed},
    render::{
        depth::Focus,
        titlebar::{self, Decor, Look, UNIFIED_HEIGHT},
    },
    state::Dashi,
};

/// How long a unified window's lights take to go or come back (`set_controls_visible`).
const CONTROLS_FADE: Duration = Duration::from_millis(140);

/// How long the lights' fade takes: none with Reduce Motion.
fn controls_fade(reduce_motion: bool) -> Duration {
    if reduce_motion {
        Duration::ZERO
    } else {
        CONTROLS_FADE
    }
}

/// How much of a window's lights shows at `now`, from 0 to 1, as `fade` has
/// come (`reduce_motion`: at once); None when none does (its app hid them
/// and they have faded out).
pub(crate) fn controls_alpha(fade: &Focus, reduce_motion: bool, now: Instant) -> Option<f32> {
    let alpha = fade.value(now, controls_fade(reduce_motion)) as f32;
    (alpha > 0.0).then_some(alpha.min(1.0))
}

/// What the shell sets with `chrome`: Dark Mode for the title bars, the corner radius, Reduce Motion,
/// how high a unified window's toolbar strip is (its lights centered in it; Text size grows it), and
/// whether the windows Dashi frames keep the border they are resized by (not on a TV).
#[derive(Debug, Clone, Copy)]
pub(crate) struct ChromeStyle {
    pub dark: bool,
    pub radius: i32,
    pub reduce_motion: bool,
    pub row: i32,
    pub resize: bool,
}

impl Default for ChromeStyle {
    fn default() -> Self {
        Self {
            dark: false,
            radius: 10,
            reduce_motion: false,
            row: UNIFIED_HEIGHT,
            resize: true,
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

/// What there is to press of chrome `decor` (`fullscreen`: the window is;
/// `hidden`: its app hid its lights): nothing where nothing is drawn.
pub(crate) fn pressed(decor: Decor, fullscreen: bool, hidden: bool) -> Decor {
    if decor == Decor::Unified && hidden {
        return Decor::None;
    }
    decor.pressed(fullscreen)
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

    /// dashi-chrome-v1 `set_style` (or the object's destruction). Going
    /// standard shows the lights again, for when it is unified next.
    pub(crate) fn set_unified(&mut self, surface: &WlSurface, unified: bool) {
        if let Some(entry) = self.windows.by_surface_mut(surface) {
            entry.unified = unified;
            if !unified {
                entry.controls_hidden = false;
                entry.controls_origin = smithay::utils::Point::from((0, 0));
                entry.controls_fade = Focus::settled(true, Instant::now());
            }
        }
        self.update_decor(surface);
        self.send_controls(surface);
    }

    /// dashi-chrome-v1 `set_controls_visible`: a unified window's lights go
    /// or come back, fading (at once with Reduce Motion). While they are
    /// hidden, presses there go to the surface; `controls` still says where
    /// they would be.
    pub(crate) fn set_controls_visible(&mut self, surface: &WlSurface, visible: bool) {
        let length = controls_fade(self.chrome_style.reduce_motion);
        let Some(entry) = self.windows.by_surface_mut(surface) else {
            return;
        };
        if entry.controls_hidden != visible {
            return;
        }
        entry.controls_hidden = !visible;
        entry.controls_fade.follow(visible, Instant::now(), length);
        if !visible {
            entry.hover = None;
        }
        // The fade is the compositor's own motion: the screens keep drawing while it runs.
        self.wakes.poke();
    }

    /// How much of `window`'s lights shows now, from 0 to 1 (all of it for
    /// a window it doesn't know); None while its app hides them.
    pub(crate) fn lights_alpha(&self, window: &smithay::desktop::Window) -> Option<f32> {
        let reduce = self.chrome_style.reduce_motion;
        self.windows.by_window(window).map_or(Some(1.0), |entry| {
            controls_alpha(&entry.controls_fade, reduce, Instant::now())
        })
    }

    pub(super) fn send_controls(&self, surface: &WlSurface) {
        for (_, chrome) in self.chrome_objects.iter().filter(|(s, _)| s == surface) {
            dashi_chrome::send_controls(chrome, self.controls_of(surface));
        }
    }

    /// Where a window's controls are, for its app to keep clear: none unless it is unified.
    fn controls_of(&self, surface: &WlSurface) -> Option<(i32, i32, i32, i32)> {
        let row = self.chrome_style.row;
        let entry = self
            .windows
            .by_surface(surface)
            .filter(|entry| entry.decor == Decor::Unified)?;
        let (_, _, width, height) = titlebar::controls(row);
        let at = entry.lights_origin(row);
        Some((at.x, at.y, width, height))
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
                ink: entry.lights_ink.filter(|_| entry.decor == Decor::Unified),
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::render::titlebar::{Part, part_at};

    #[test]
    fn hidden_lights_take_no_press() {
        // Over a unified window's first light: Close while shown, the app's own while hidden.
        let at = |decor| part_at(20.0, 19.0, 600, decor, UNIFIED_HEIGHT);
        assert_eq!(at(pressed(Decor::Unified, false, false)), Some(Part::Close));
        assert_eq!(at(pressed(Decor::Unified, false, true)), None);
        assert_eq!(at(pressed(Decor::Unified, true, true)), None);
        // Hiding asked of a window with a title bar changes nothing there.
        let bar = |decor| part_at(20.0, 14.0, 600, decor, UNIFIED_HEIGHT);
        assert_eq!(
            bar(pressed(Decor::Standard, false, true)),
            Some(Part::Close)
        );
    }

    #[test]
    fn lights_fade_out_and_back_in() {
        let start = Instant::now();
        let mut fade = Focus::settled(true, start);
        assert_eq!(controls_alpha(&fade, false, start), Some(1.0));
        fade.follow(false, start, controls_fade(false));
        let midway = start + Duration::from_millis(70);
        let alpha = controls_alpha(&fade, false, midway).unwrap_or(0.0);
        assert!(alpha > 0.0 && alpha < 0.5, "going: {alpha}");
        let gone = start + CONTROLS_FADE;
        assert_eq!(controls_alpha(&fade, false, gone), None);
        // Back from where it got to, without a jump.
        fade.follow(true, midway, controls_fade(false));
        assert_eq!(controls_alpha(&fade, false, midway), Some(alpha));
        assert_eq!(
            controls_alpha(&fade, false, midway + CONTROLS_FADE),
            Some(1.0)
        );
    }

    #[test]
    fn reduce_motion_hides_the_lights_at_once() {
        let start = Instant::now();
        let mut fade = Focus::settled(true, start);
        fade.follow(false, start, controls_fade(true));
        assert_eq!(controls_alpha(&fade, true, start), None);
    }
}
