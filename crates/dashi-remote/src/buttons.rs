//! The remote's buttons: the bits its report holds (docs/tv/notes/remote.md, "What the bench has shown") and the
//! key each one presses. The list is fixed: the virtual keyboard can press nothing else.

/// The report that holds the buttons (its Report Reference's ID).
pub(crate) const BUTTONS_REPORT: u8 = 0xFB;

/// The center button's key: Enter, or the trackpad's click while touch is a pointer (hands.rs).
pub(crate) const CENTER: u16 = 28;

/// Siri's key, KEY_VOICECOMMAND: while it is held the remote sends its voice (voice.rs).
pub(crate) const SIRI: u16 = 582;

/// Linux's key codes (`linux/input-event-codes.h`), by the report's bits from 0.
///
/// - Back is Escape: it closes the topmost thing in every app and in the login screen.
/// - Power is never `KEY_POWER` or `KEY_SLEEP`, which logind acts on by itself.
pub(crate) const KEYS: [u16; 13] = [
    172,    // TV/Home: KEY_HOMEPAGE
    115,    // Volume up: KEY_VOLUMEUP
    114,    // Volume down: KEY_VOLUMEDOWN
    CENTER, // KEY_ENTER
    245,    // Power: KEY_DISPLAY_OFF
    SIRI,   // Siri: KEY_VOICECOMMAND
    1,      // Back: KEY_ESC
    113,    // Mute: KEY_MUTE
    164,    // Play/Pause: KEY_PLAYPAUSE
    103,    // Up: KEY_UP
    106,    // Right: KEY_RIGHT
    108,    // Down: KEY_DOWN
    105,    // Left: KEY_LEFT
];

/// A key going down or up.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Press {
    pub(crate) key: u16,
    pub(crate) down: bool,
}

/// The buttons held, as the last report said.
#[derive(Debug, Default)]
pub(crate) struct Buttons {
    held: u16,
}

impl Buttons {
    /// What a report changed. Every report is the whole state, so one that was lost costs nothing but time; one too
    /// short to hold it is ignored, and so are bits no button has.
    pub(crate) fn report(&mut self, value: &[u8]) -> Vec<Press> {
        match value {
            [low, high, ..] => self.become_held(u16::from_le_bytes([*low, *high])),
            _ => Vec::new(),
        }
    }

    /// Nothing is held any more: the link went, and a key must not stay down.
    pub(crate) fn release(&mut self) -> Vec<Press> {
        self.become_held(0)
    }

    fn become_held(&mut self, now: u16) -> Vec<Press> {
        let changed = self.held ^ now;
        self.held = now;
        let mut presses: Vec<Press> = KEYS
            .iter()
            .enumerate()
            .filter(|(bit, _)| changed >> bit & 1 == 1)
            .map(|(bit, &key)| Press {
                key,
                down: now >> bit & 1 == 1,
            })
            .collect();
        // A roll from one button to the next lets go of the first before it presses the second.
        presses.sort_by_key(|press| press.down);
        presses
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ENTER: u16 = 28;
    const ESC: u16 = 1;

    #[test]
    fn a_button_goes_down_and_up_once() {
        let mut buttons = Buttons::default();
        let down = Press {
            key: ENTER,
            down: true,
        };
        assert_eq!(buttons.report(&[0x08, 0]), [down]);
        assert_eq!(buttons.report(&[0x08, 0]), []);
        assert_eq!(
            buttons.report(&[0, 0]),
            [Press {
                down: false,
                ..down
            }]
        );
    }

    #[test]
    fn a_roll_releases_before_it_presses() {
        let mut buttons = Buttons::default();
        buttons.report(&[0x40, 0]);
        let keys: Vec<_> = buttons
            .report(&[0x08, 0])
            .iter()
            .map(|p| (p.key, p.down))
            .collect();
        assert_eq!(keys, [(ESC, false), (ENTER, true)]);
    }

    #[test]
    fn a_lost_link_lets_everything_go() {
        let mut buttons = Buttons::default();
        buttons.report(&[0x00, 0x12]);
        let released = buttons.release();
        assert_eq!(released.len(), 2);
        assert!(released.iter().all(|press| !press.down));
        assert_eq!(buttons.release(), []);
    }

    #[test]
    fn short_reports_and_unknown_bits_press_nothing() {
        let mut buttons = Buttons::default();
        assert_eq!(buttons.report(&[]), []);
        assert_eq!(buttons.report(&[0x08]), []);
        assert_eq!(buttons.report(&[0x00, 0xE0]), []);
    }

    #[test]
    fn power_never_turns_the_machine_off() {
        // KEY_POWER, KEY_SLEEP, KEY_SUSPEND, KEY_POWER2: what logind listens for.
        assert!(KEYS.iter().all(|key| ![116, 142, 205, 0x164].contains(key)));
    }
}
