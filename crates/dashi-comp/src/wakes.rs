//! When a screen with nothing new to draw stops looking (sleeps), and what
//! wakes it. An idle desktop is not redrawn at the refresh rate, forever.
//!
//! A screen keeps looking at its refresh while it draws, and after a poke:
//! `QUIET_TURNS` turns after input, an IPC request (one that only answers
//! changes nothing: ipc/incoming.rs) or the compositor's own motion (what
//! starts a fade, which may draw nothing new on its first frame), and at least
//! `CLIENT_TURNS` after a client's request or a frame drawn. A client's
//! changes come in its own requests, each of which wakes the screen at once,
//! so a client that draws a few times a second (a tag that breathes, a caret
//! that blinks) is drawn as it commits and its screen sleeps in between: a
//! frame stirring the full 30 turns kept a screen looking at its refresh for
//! as long as such a client ran (decisions.md D1342). Then it sleeps, looking
//! only once a second (backend/udev/frame.rs). Anything else that wakes the
//! event loop (a timer, a channel: a slide's or the overview's frame timer, a
//! video frame, the idle watch's tick) makes a sleeping screen look once: it
//! draws if anything changed, and sleeps again at once if not.

/// Turns with nothing new (frames at the refresh) before a screen sleeps,
/// after input, IPC, or the compositor's own motion.
pub(crate) const QUIET_TURNS: u32 = 30;
/// The least turns a screen still looks after a client's request or a frame:
/// a change a client's request makes shows in a frame or two.
pub(crate) const CLIENT_TURNS: u32 = 3;

/// What woke the event loop in one turn of it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Woke {
    /// Only screens' frame timers and vblanks.
    Frames,
    /// Something else (a timer, a channel): sleeping screens look once.
    Other,
    /// A client's request: screens look again for a few turns.
    Client,
    /// Input, IPC, the compositor's own motion: screens look again for a while.
    Poked,
}

#[derive(Default)]
pub(crate) struct Wakes {
    /// A frame timer or vblank ran in this turn of the loop.
    frame_turn: bool,
    /// A client's request came in this turn.
    client: bool,
    /// Something said it may have changed what shows, in this turn (it may
    /// share the turn with a frame timer, which would hide it otherwise).
    poked: bool,
    /// Screens (outputs' names) that alone look again for a while: a slide in one screen's row.
    aimed: Vec<String>,
}

impl Wakes {
    /// A screen's frame timer or vblank is what runs.
    pub(crate) fn frame_turn(&mut self) {
        self.frame_turn = true;
    }

    /// Input, IPC, the compositor's own motion: what shows may have changed,
    /// or start changing a frame or more from now.
    pub(crate) fn poke(&mut self) {
        self.poked = true;
    }

    /// What changes shows on screen `output` alone: it looks again for a while, and the
    /// turn wakes no other screen (a slide in one screen's row).
    pub(crate) fn aim(&mut self, output: String) {
        self.frame_turn = true;
        if !self.aimed.contains(&output) {
            self.aimed.push(output);
        }
    }

    /// The screens aimed at in this turn (`aim`), taken.
    pub(crate) fn take_aimed(&mut self) -> Vec<String> {
        std::mem::take(&mut self.aimed)
    }

    /// A client's request: what it changes, it commits.
    pub(crate) fn client(&mut self) {
        self.client = true;
    }

    /// The end of a turn of the loop: what woke it.
    pub(crate) fn turn_ended(&mut self) -> Woke {
        let woke = if self.poked {
            Woke::Poked
        } else if self.client {
            Woke::Client
        } else if self.frame_turn {
            Woke::Frames
        } else {
            Woke::Other
        };
        self.poked = false;
        self.client = false;
        self.frame_turn = false;
        woke
    }
}

/// One screen's turns with nothing new it still looks for before it sleeps.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Quiet {
    left: u32,
}

impl Default for Quiet {
    /// A new screen looks for a while, as after a poke.
    fn default() -> Self {
        Quiet { left: QUIET_TURNS }
    }
}

impl Quiet {
    /// Input, IPC, the compositor's own motion: look again for a while.
    pub(crate) fn stir(&mut self) {
        self.left = QUIET_TURNS;
    }

    /// A client's request, or a frame drawn: look again for a few turns at
    /// least (a while still, when a poke said so).
    pub(crate) fn nudge(&mut self) {
        self.left = self.left.max(CLIENT_TURNS);
    }

    /// A turn with nothing new: whether it may sleep now.
    pub(crate) fn idle_turn(&mut self) -> bool {
        self.left = self.left.saturating_sub(1);
        self.left == 0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_slide_wakes_only_its_screens() {
        let mut wakes = Wakes::default();
        wakes.aim("HDMI-A-1".into());
        wakes.aim("HDMI-A-1".into());
        // Its turn is a frame's: the other screens are not woken for it.
        assert_eq!(wakes.take_aimed(), vec!["HDMI-A-1".to_owned()]);
        assert_eq!(wakes.turn_ended(), Woke::Frames);
        assert!(wakes.take_aimed().is_empty());
    }

    #[test]
    fn a_turn_says_what_woke_it() {
        let mut wakes = Wakes::default();
        wakes.frame_turn();
        assert_eq!(wakes.turn_ended(), Woke::Frames);
        assert_eq!(wakes.turn_ended(), Woke::Other);
        // A poke in a frame timer's turn is not lost, and is spent.
        wakes.frame_turn();
        wakes.poke();
        assert_eq!(wakes.turn_ended(), Woke::Poked);
        wakes.frame_turn();
        assert_eq!(wakes.turn_ended(), Woke::Frames);
        // A client's request is less than a poke, more than a frame.
        wakes.frame_turn();
        wakes.client();
        assert_eq!(wakes.turn_ended(), Woke::Client);
        wakes.client();
        wakes.poke();
        assert_eq!(wakes.turn_ended(), Woke::Poked);
    }

    #[test]
    fn a_screen_sleeps_after_quiet_turns_and_a_stir_keeps_it_looking() {
        let mut quiet = Quiet::default();
        for _ in 1..QUIET_TURNS {
            assert!(!quiet.idle_turn());
        }
        assert!(quiet.idle_turn());
        // Woken by a timer and still nothing new: asleep again at once.
        assert!(quiet.idle_turn());
        // A poke: it looks again for a while.
        quiet.stir();
        for _ in 1..QUIET_TURNS {
            assert!(!quiet.idle_turn());
        }
        assert!(quiet.idle_turn());
    }

    /// A tag that breathes four times a second on a 60 Hz screen (Keep Awake's steam):
    /// each step is a client's commit and a frame. It used to stir the screen for 30
    /// turns, longer than the 15 between steps, so the screen looked at 60 Hz for as
    /// long as the tag breathed. Now it looks a few turns after each and sleeps.
    #[test]
    fn a_client_drawing_a_few_times_a_second_lets_its_screen_sleep_between() {
        let mut quiet = Quiet::default();
        while !quiet.idle_turn() {}
        let mut looks = 0;
        for _step in 0..4 {
            // The commit wakes it; the look draws the frame.
            quiet.nudge();
            quiet.nudge();
            looks += 1;
            // The turns until it sleeps, out of the 14 before the next step.
            let mut idle = 0;
            while !quiet.idle_turn() {
                idle += 1;
                assert!(idle < 14, "still looking at the next step");
            }
            looks += idle + 1;
        }
        assert_eq!(looks, 4 * (1 + CLIENT_TURNS));
        // After a poke, a frame doesn't cut the while short.
        quiet.stir();
        quiet.nudge();
        for _ in 1..QUIET_TURNS {
            assert!(!quiet.idle_turn());
        }
        assert!(quiet.idle_turn());
    }
}
