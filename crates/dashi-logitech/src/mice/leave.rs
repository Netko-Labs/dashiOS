//! The service stops, or its package is removed: every mouse is let go and
//! its buttons given back first, or a diverted one would do nothing until
//! the mouse is switched off and on.

use std::time::{Duration, Instant};

use super::engine::Mice;
use super::known::Driver;

impl Mice {
    /// Let go of every node and keep any session from driving them again.
    /// Waits `within` at most for the node threads; false if one was still
    /// at it by then.
    pub(crate) fn leave(&self, within: Duration) -> bool {
        let deadline = Instant::now() + within;
        {
            let mut state = self.inner.state();
            state.closing = true;
            state.driver = Driver::Nobody;
            state.stop_nodes();
        }
        while !self.inner.state().nodes.is_empty() {
            if Instant::now() >= deadline {
                return false;
            }
            std::thread::sleep(Duration::from_millis(5));
        }
        true
    }
}
