//! When a hold ends by itself: nothing can leave the screen stuck on a still.

use std::time::{Duration, Instant};

use serde::Serialize;

/// A hold's length when the shell names none.
pub(crate) const DEFAULT_TIMEOUT: Duration = Duration::from_secs(60);
/// The shortest and longest a shell may ask for.
const LEAST_MS: u64 = 1_000;
const MOST_MS: u64 = 300_000;

/// Why a hold ended without a `thaw` (the `thawed` event's `reason`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Ending {
    /// Its time ran out.
    Timeout,
    /// The screen locked.
    Lock,
    /// A screen came, went, moved, or changed its scale or mode.
    Screens,
    /// A new `freeze` took its place.
    Replaced,
    /// The connection that asked is gone (no one hears this one).
    Gone,
}

/// What the hold's watch sees at a tick.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Watch {
    pub owner_open: bool,
    pub locked: bool,
    pub same_screens: bool,
}

/// The hold's length: `asked` milliseconds, from a second to five minutes, else the default.
pub(crate) fn timeout(asked: Option<u64>) -> Result<Duration, String> {
    match asked {
        None => Ok(DEFAULT_TIMEOUT),
        Some(ms) if (LEAST_MS..=MOST_MS).contains(&ms) => Ok(Duration::from_millis(ms)),
        Some(_) => Err(format!("`timeoutMs` must be from {LEAST_MS} to {MOST_MS}")),
    }
}

/// Whether, and why, a hold ends at `now`: its owner gone first, then the lock, the screens, the time.
pub(crate) fn ending(deadline: Instant, now: Instant, watch: Watch) -> Option<Ending> {
    if !watch.owner_open {
        Some(Ending::Gone)
    } else if watch.locked {
        Some(Ending::Lock)
    } else if !watch.same_screens {
        Some(Ending::Screens)
    } else if now >= deadline {
        Some(Ending::Timeout)
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const FINE: Watch = Watch {
        owner_open: true,
        locked: false,
        same_screens: true,
    };

    #[test]
    fn the_timeout_is_bounded() {
        assert_eq!(timeout(None), Ok(DEFAULT_TIMEOUT));
        assert_eq!(timeout(Some(5_000)), Ok(Duration::from_secs(5)));
        assert!(timeout(Some(10)).is_err());
        assert!(timeout(Some(3_600_000)).is_err());
    }

    #[test]
    fn a_hold_ends_by_itself() {
        let now = Instant::now();
        let later = now + Duration::from_secs(60);
        assert_eq!(ending(later, now, FINE), None);
        assert_eq!(ending(later, later, FINE), Some(Ending::Timeout));
        let gone = Watch {
            owner_open: false,
            ..FINE
        };
        assert_eq!(ending(later, now, gone), Some(Ending::Gone));
        let locked = Watch {
            locked: true,
            ..FINE
        };
        assert_eq!(ending(later, now, locked), Some(Ending::Lock));
        let moved = Watch {
            same_screens: false,
            ..FINE
        };
        assert_eq!(ending(later, now, moved), Some(Ending::Screens));
        // The owner gone outranks the rest: no one is told.
        let all = Watch {
            owner_open: false,
            locked: true,
            same_screens: false,
        };
        assert_eq!(ending(later, later, all), Some(Ending::Gone));
    }
}
