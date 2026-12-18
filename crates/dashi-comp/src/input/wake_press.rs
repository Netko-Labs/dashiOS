//! The press that wakes dark screens. The shell may say that input while they are dark only
//! wakes them (`power {on: false, swallow: true}`, a TV: the person cannot see what a press
//! would choose): a key or a button pressed then goes to nothing, nor does its release, which
//! may come after the screens are lit again. The `active` event still goes out, and the shell
//! lights the screens on it (`power {on: true}`), which ends this.

/// What is swallowed, and the keys and buttons whose release still is.
#[derive(Debug, Default)]
pub(crate) struct WakePress {
    armed: bool,
    keys: Vec<u32>,
    buttons: Vec<u32>,
}

impl WakePress {
    /// The screens went dark with `swallow` (`true`), or were lit again.
    pub(crate) fn arm(&mut self, armed: bool) {
        self.armed = armed;
    }

    /// Whether this key's press or release is dropped.
    pub(crate) fn takes_key(&mut self, code: u32, pressed: bool) -> bool {
        take(&mut self.keys, self.armed, code, pressed)
    }

    /// Whether this button's press or release is dropped.
    pub(crate) fn takes_button(&mut self, code: u32, pressed: bool) -> bool {
        take(&mut self.buttons, self.armed, code, pressed)
    }
}

fn take(held: &mut Vec<u32>, armed: bool, code: u32, pressed: bool) -> bool {
    let at = held.iter().position(|each| *each == code);
    match (pressed, at) {
        (true, None) if armed => {
            held.push(code);
            true
        }
        // A key that repeats while the screens are dark.
        (true, Some(_)) => true,
        (true, None) => false,
        (false, Some(at)) => {
            held.remove(at);
            true
        }
        (false, None) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_press_while_dark_and_its_release_go_nowhere_and_the_next_press_is_the_apps() {
        let mut wake = WakePress::default();
        assert!(!wake.takes_key(28, true), "lit: every key is delivered");
        assert!(!wake.takes_key(28, false));
        wake.arm(true);
        assert!(wake.takes_key(28, true));
        // The shell lit the screens before the key came up.
        wake.arm(false);
        assert!(
            wake.takes_key(28, false),
            "its release is not delivered alone"
        );
        assert!(!wake.takes_key(28, true), "the next press is");
        assert!(!wake.takes_key(28, false));
    }

    #[test]
    fn buttons_are_kept_apart_from_keys_and_a_release_from_before_the_dark_is_delivered() {
        let mut wake = WakePress::default();
        wake.arm(true);
        assert!(
            !wake.takes_key(57, false),
            "held since before: its release ends it"
        );
        assert!(wake.takes_button(272, true));
        assert!(!wake.takes_key(272, false), "a key with a button's number");
        assert!(wake.takes_button(272, false));
    }
}
