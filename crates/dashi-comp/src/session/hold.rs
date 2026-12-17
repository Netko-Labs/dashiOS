//! The hold's life (`freeze`, render/frozen/): started by the shell, watched
//! four times a second, and ended by `thaw`, or by itself (lease.rs) on its
//! timeout, when the shell's connection drops, when the screen locks, or when
//! the screens change. Nothing can leave the screen stuck on a still.

use std::time::{Duration, Instant};

use smithay::reexports::calloop::timer::{TimeoutAction, Timer};

use crate::{
    ipc::{ConnectionId, protocol::Event},
    render::frozen::{Ending, Frozen, Watch, ending},
    state::Dashi,
};

/// How often the watch looks.
const TICK: Duration = Duration::from_millis(250);

impl Dashi {
    /// Hold `frozen` (one at a time: one already held ends, `replaced`), with its watch.
    pub(crate) fn start_hold(&mut self, frozen: Frozen) {
        self.end_hold(Some(Ending::Replaced));
        let id = frozen.id;
        self.frozen.current = Some(frozen);
        let watch = Timer::from_duration(TICK);
        let inserted = self.loop_handle.insert_source(watch, move |_, _, state| {
            if state.watch_hold(id) {
                TimeoutAction::ToDuration(TICK)
            } else {
                TimeoutAction::Drop
            }
        });
        // No watch, no hold.
        if let Err(error) = inserted {
            tracing::warn!(%error, "the hold's watch");
            self.end_hold(None);
        }
    }

    /// End the hold, if there is one; `why` is said to the shell (`thawed`) unless it asked or is gone.
    pub(crate) fn end_hold(&mut self, why: Option<Ending>) {
        let Some(frozen) = self.frozen.current.take() else {
            return;
        };
        tracing::debug!(id = frozen.id, ?why, "the hold ends");
        if let Some(reason) = why.filter(|why| *why != Ending::Gone) {
            self.ipc.emit(Event::Thawed {
                id: frozen.id,
                reason,
            });
        }
    }

    /// The connection `id` is gone: a hold it asked for ends with it.
    pub(crate) fn hold_owner_gone(&mut self, id: ConnectionId) {
        if self.frozen.current.as_ref().is_some_and(|f| f.owner == id) {
            self.end_hold(Some(Ending::Gone));
        }
    }

    /// One look of hold `id`'s watch: false once it has ended (or another took its place).
    fn watch_hold(&mut self, id: u64) -> bool {
        let Some(frozen) = self.frozen.current.as_ref().filter(|f| f.id == id) else {
            return false;
        };
        let watch = Watch {
            owner_open: self.ipc.is_open(frozen.owner),
            locked: self.lock.locked,
            same_screens: self.same_screens(frozen),
        };
        match ending(frozen.deadline, Instant::now(), watch) {
            Some(why) => {
                self.end_hold(Some(why));
                false
            }
            None => true,
        }
    }

    /// Whether the screens are still the ones held: the same names, places and scales.
    fn same_screens(&self, frozen: &Frozen) -> bool {
        let now: Vec<_> = self
            .space
            .outputs()
            .filter(|output| self.mirrors.of(output).is_none())
            .filter_map(|output| {
                let area = self.space.output_geometry(output)?;
                Some((
                    output.name(),
                    area,
                    output.current_scale().fractional_scale(),
                ))
            })
            .collect();
        now.len() == frozen.screens.len()
            && frozen.screens.iter().all(|held| {
                now.iter().any(|(name, area, scale)| {
                    *name == held.name && *area == held.area && *scale == held.scale
                })
            })
    }
}
