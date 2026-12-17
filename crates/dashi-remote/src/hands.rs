//! The remote's reports as what they do: buttons as keys, and touch as the session asked (asked.rs).

use std::io;
use std::time::{Duration, Instant};

use crate::asked::Use;
use crate::buttons::{CENTER, Press};
use crate::glide::Glide;
use crate::keyboard::Keyboard;
use crate::pad::Pad;
use crate::steps::Steps;
use crate::touch::Touches;

pub(crate) struct Hands {
    keyboard: Keyboard,
    pad: Pad,
    /// The trackpad's touches on their way to it.
    glide: Glide,
    /// What `glide` counts time from.
    since: Instant,
    steps: Steps,
    touch_is: Use,
    /// The center button is down as the trackpad's click: its release is the click's, whatever touch is by then.
    clicking: bool,
    /// A finger is on the surface.
    touched: bool,
}

impl Hands {
    pub(crate) fn open() -> io::Result<Self> {
        Ok(Self {
            keyboard: Keyboard::open()?,
            pad: Pad::open()?,
            glide: Glide::default(),
            since: Instant::now(),
            steps: Steps::default(),
            touch_is: Use::default(),
            clicking: false,
            touched: false,
        })
    }

    pub(crate) fn press(&mut self, presses: &[Press]) -> io::Result<()> {
        let mut keys = Vec::with_capacity(presses.len());
        for &press in presses {
            if press.down {
                self.steps.pressed();
            }
            let clicks = if press.down {
                self.touch_is == Use::Pointer
            } else {
                self.clicking
            };
            if press.key == CENTER && clicks {
                self.clicking = press.down;
                self.pad.click(press.down)?;
            } else {
                keys.push(press);
            }
        }
        self.keyboard.press(&keys)
    }

    pub(crate) fn touch(&mut self, touches: &Touches) -> io::Result<()> {
        self.touched = touches.fingers.iter().any(Option::is_some);
        match self.touch_is {
            Use::Nothing => Ok(()),
            Use::Pointer => {
                self.glide.hear(touches, self.since.elapsed());
                self.play()
            }
            Use::Steps => match self.steps.touch(touches) {
                Some(key) => self
                    .keyboard
                    .press(&[Press { key, down: true }])
                    .and_then(|()| self.keyboard.press(&[Press { key, down: false }])),
                None => Ok(()),
            },
        }
    }

    /// How long until `play` has more to do; None when it has nothing.
    pub(crate) fn wait(&self) -> Option<Duration> {
        self.glide.wait()
    }

    /// The trackpad's fingers as they are by now.
    pub(crate) fn play(&mut self) -> io::Result<()> {
        for fingers in self.glide.play(self.since.elapsed()) {
            self.pad.touch(fingers)?;
        }
        Ok(())
    }

    /// Touch is for something else now: a finger that is down belongs to what it was for.
    pub(crate) fn become_for(&mut self, wanted: Use) -> io::Result<()> {
        if wanted == self.touch_is {
            return Ok(());
        }
        self.touch_is = wanted;
        self.let_go()
    }

    /// The remote went: nothing touches any more. (Its buttons are let go of by whoever held them.)
    pub(crate) fn lift(&mut self) -> io::Result<()> {
        self.touched = false;
        self.let_go()
    }

    fn let_go(&mut self) -> io::Result<()> {
        self.steps = Steps::default();
        if self.touched {
            self.steps.wait_for_lift();
        }
        self.clicking = false;
        self.glide = Glide::default();
        self.pad.release()
    }
}
