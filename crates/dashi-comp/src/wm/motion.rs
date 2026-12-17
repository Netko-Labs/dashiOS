//! Windows flying to and from their Dock tile: minimize shrinks a window into
//! its tile (`animation-target` says where tiles are), and bringing it back
//! grows it out again. A new window rises out of its app's tile (M2, `place`'s
//! `rise`): it lifts as the squircle it was, its corners relaxing into the
//! window's as it widens, and lands with a small settle. With Reduce Motion,
//! or without a tile, they just go.

use std::{
    collections::HashMap,
    time::{Duration, Instant},
};

use smithay::{
    reexports::calloop::timer::{TimeoutAction, Timer},
    utils::{Logical, Rectangle},
};

use super::windows::WindowId;
use crate::{ipc::methods::windows::AnimationTarget, state::Dashi};

const FLIGHT: Duration = Duration::from_millis(300);
/// A new window's rise: MO-1's ceiling.
const RISE: Duration = Duration::from_millis(300);
/// How far past its frame a rising window goes before it settles (1.5 %), as a back-out curve's overshoot.
const SETTLE: f64 = 0.65;
/// A tile's corner, as a share of its side: the squircle's look at the start of a rise.
pub(crate) const SQUIRCLE_CORNER: f64 = 0.225;

/// A minimize or restore (`Fold`), or a new window rising out of its app's tile (`Rise`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Kind {
    Fold,
    Rise,
}

/// A window on its way between two frames.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Flight {
    pub from: Rectangle<i32, Logical>,
    pub to: Rectangle<i32, Logical>,
    pub started: Instant,
    pub kind: Kind,
}

/// Ease-out cubic: a fold's.
fn out(t: f64) -> f64 {
    1.0 - (1.0 - t).powi(3)
}

/// A back-out curve: past 1 by about 1.5 % around three quarters through, then settled: a rise's.
pub(crate) fn settle(t: f64) -> f64 {
    let u = t - 1.0;
    1.0 + (SETTLE + 1.0) * u.powi(3) + SETTLE * u.powi(2)
}

impl Flight {
    fn length(&self) -> Duration {
        match self.kind {
            Kind::Fold => FLIGHT,
            Kind::Rise => RISE,
        }
    }

    /// How far it has got: the eased share (past 1 while a rise settles), and whether it has arrived.
    pub(crate) fn progress(&self) -> (f64, bool) {
        let t =
            (self.started.elapsed().as_secs_f64() / self.length().as_secs_f64()).clamp(0.0, 1.0);
        let eased = match self.kind {
            Kind::Fold => out(t),
            Kind::Rise => settle(t),
        };
        (eased, t >= 1.0)
    }

    /// Where it is now (eased), and whether it has arrived. A rise aims at `to` as the window is now (`to_now`).
    pub(crate) fn now(&self) -> (Rectangle<f64, Logical>, bool) {
        self.toward(self.to)
    }

    /// Where it is now on its way to `to`.
    pub(crate) fn toward(&self, to: Rectangle<i32, Logical>) -> (Rectangle<f64, Logical>, bool) {
        let (e, arrived) = self.progress();
        let mix = |a: i32, b: i32| f64::from(a) + (f64::from(b) - f64::from(a)) * e;
        let rect = Rectangle::new(
            (
                mix(self.from.loc.x, to.loc.x),
                mix(self.from.loc.y, to.loc.y),
            )
                .into(),
            (
                mix(self.from.size.w, to.size.w),
                mix(self.from.size.h, to.size.h),
            )
                .into(),
        );
        (rect, arrived)
    }

    /// A rise's corner, in logical points at its size now: the tile's squircle corner, relaxing into the window's `radius`.
    pub(crate) fn corner(&self, radius: f64) -> Option<f64> {
        if self.kind != Kind::Rise {
            return None;
        }
        let (e, _) = self.progress();
        let e = e.clamp(0.0, 1.0);
        let tile = SQUIRCLE_CORNER * f64::from(self.from.size.w.min(self.from.size.h));
        Some(tile + (radius - tile) * e)
    }
}

#[derive(Default)]
pub(crate) struct Motion {
    /// Each window's Dock tile (global logical).
    pub targets: HashMap<WindowId, Rectangle<i32, Logical>>,
    pub flights: HashMap<WindowId, Flight>,
}

impl Dashi {
    /// `animation-target {targets: [{window, rect}]}`; a null rect forgets it.
    pub(crate) fn set_animation_targets(&mut self, targets: &[AnimationTarget]) {
        for target in targets {
            let id = target.window.0;
            match target.rect {
                Some(rect) => self.motion.targets.insert(id, rect.at_least(1)),
                None => self.motion.targets.remove(&id),
            };
        }
    }

    /// Fly `id` between `from` and its tile (`into` true: into it). False when it just goes.
    pub(crate) fn fly(&mut self, id: WindowId, frame: Rectangle<i32, Logical>, into: bool) -> bool {
        let Some(tile) = self
            .motion
            .targets
            .get(&id)
            .copied()
            .filter(|_| !self.chrome_style.reduce_motion)
        else {
            return false;
        };
        let (from, to) = if into { (frame, tile) } else { (tile, frame) };
        self.start_flight(id, from, to, Kind::Fold);
        true
    }

    /// A new window, just placed on the Space that shows, rises out of `tile` (its app's, the shell's word, M2)
    /// to its frame as it is drawn: none under Reduce Motion.
    pub(crate) fn rise(&mut self, id: WindowId, tile: Rectangle<i32, Logical>) {
        if self.chrome_style.reduce_motion {
            return;
        }
        let Some(frame) = self.outer_frame(id) else {
            return;
        };
        self.start_flight(id, tile, frame, Kind::Rise);
        // Its first frames are new to the screens: they keep looking while it rises.
        self.wakes.poke();
    }

    /// Where window `id`'s flight draws it now: a rise aims at the window's frame as it is (the shell may size it as it rises).
    pub(crate) fn flight_rect(&self, id: WindowId, flight: &Flight) -> Rectangle<f64, Logical> {
        match flight.kind {
            Kind::Rise => flight.toward(self.outer_frame(id).unwrap_or(flight.to)).0,
            Kind::Fold => flight.now().0,
        }
    }

    /// Window `id`'s frame as it shows, its title bar included (global logical).
    pub(crate) fn outer_frame(&self, id: WindowId) -> Option<Rectangle<i32, Logical>> {
        let window = self.windows.get(id)?.window.clone();
        let at = self.space.element_location(&window)?;
        let bar = self.bar_height(&window);
        let size = window.geometry().size;
        Some(Rectangle::new(
            (at.x, at.y - bar).into(),
            (size.w, size.h + bar).into(),
        ))
    }

    fn start_flight(
        &mut self,
        id: WindowId,
        from: Rectangle<i32, Logical>,
        to: Rectangle<i32, Logical>,
        kind: Kind,
    ) {
        let started = Instant::now();
        let flight = Flight {
            from,
            to,
            started,
            kind,
        };
        self.motion.flights.insert(id, flight);
        let _ = self.loop_handle.insert_source(
            Timer::from_duration(flight.length()),
            move |_, _, state| {
                // Only its own flight ends here: a later one for the same window keeps going.
                if state
                    .motion
                    .flights
                    .get(&id)
                    .is_some_and(|now| now.started == started)
                {
                    state.motion.flights.remove(&id);
                }
                TimeoutAction::Drop
            },
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_rise_lands_a_little_past_its_frame_and_settles() {
        let peak = (0..=100)
            .map(|i| settle(f64::from(i) / 100.0))
            .fold(f64::MIN, f64::max);
        assert!((1.01..=1.02).contains(&peak), "about 1.5 % past ({peak})");
        assert!(settle(0.0).abs() < 1e-12);
        assert!((settle(1.0) - 1.0).abs() < 1e-12);
    }

    #[test]
    fn its_corners_relax_from_the_tiles_into_the_windows() {
        let from = Rectangle::new((600, 860).into(), (48, 48).into());
        let to = Rectangle::new((300, 120).into(), (900, 640).into());
        let rising = Flight {
            from,
            to,
            started: Instant::now(),
            kind: Kind::Rise,
        };
        let corner = rising.corner(10.0).unwrap_or_default();
        assert!(
            (corner - SQUIRCLE_CORNER * 48.0).abs() < 0.5,
            "a tile's corner at the start ({corner})"
        );
        let landed = Flight {
            started: Instant::now() - RISE,
            ..rising
        };
        assert!((landed.corner(10.0).unwrap_or_default() - 10.0).abs() < 1e-9);
        let folding = Flight {
            kind: Kind::Fold,
            ..rising
        };
        assert_eq!(folding.corner(10.0), None);
    }
}
