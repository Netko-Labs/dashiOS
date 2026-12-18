//! The shutdown step behind `dashi-hardware-graphics.service`: the graphics
//! card switch a `Set` of `dgpu-disable` left waiting, written once nothing
//! holds the card (docs/hardware.md, "The graphics card switch").
//!
//! Turning the card off, the firmware ejects it at once and waits up to 15 s
//! for the eject. NVIDIA's driver lets go of a card only after its last user
//! has; with one left, the removal waits for good and the reboot after it
//! hangs. So nothing is done while anything holds the card; its functions
//! are removed first, each within a time limit, and only then is the switch
//! written. Turning it on removes nothing: the card isn't on the bus.

use std::path::PathBuf;
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use serde_json::{Value, json};

use super::{KnobValue, Machine, card};
use crate::knobs::Knob;
use crate::state::CardSwitch;
use crate::sysfs::Sysfs;

/// How long one function's removal may take, and the firmware's answer (it
/// waits up to 15 s turning the card off and about 30 s turning it on). The
/// unit allows two minutes for all of it.
const REMOVE_WITHIN: Duration = Duration::from_secs(15);
const FIRMWARE_WITHIN: Duration = Duration::from_secs(45);

/// What the shutdown step did.
#[derive(Debug, PartialEq)]
pub(crate) enum Outcome {
    /// Nothing waited, or the firmware had it already.
    Nothing,
    /// The firmware has it now: `true`, the card is off from the next start.
    Applied(bool),
    /// These held the card: the change waits for the next shutdown.
    Held(Vec<String>),
    /// The change can't be made, and is dropped.
    Dropped(String),
    /// The removal or the firmware failed, or didn't answer in time.
    Failed(String),
}

impl Outcome {
    /// The outcome as JSON, said on stderr (the journal) too.
    pub(crate) fn report(&self) -> Value {
        let said = match self {
            Outcome::Nothing => None,
            Outcome::Applied(true) => {
                Some("the graphics card is off from the next start".to_owned())
            }
            Outcome::Applied(false) => {
                Some("the graphics card is on from the next start".to_owned())
            }
            Outcome::Held(names) => Some(format!(
                "the graphics card switch waits for the next shutdown: {} held the card",
                names.join(", ")
            )),
            Outcome::Dropped(why) => Some(format!("the graphics card switch is dropped: {why}")),
            Outcome::Failed(why) => Some(format!("the graphics card switch failed: {why}")),
        };
        if let Some(said) = &said {
            eprintln!("dashi-hardware: {said}");
        }
        let (outcome, extra) = match self {
            Outcome::Nothing => ("nothing", Value::Null),
            Outcome::Applied(off) => ("applied", json!(off)),
            Outcome::Held(names) => ("held", json!(names)),
            Outcome::Dropped(why) => ("dropped", json!(why)),
            Outcome::Failed(why) => ("failed", json!(why)),
        };
        json!({"outcome": outcome, "detail": extra})
    }
}

impl Machine {
    /// Write the switch that waits, if it can be done safely now.
    pub(crate) fn apply_card_switch(&self) -> Outcome {
        let switch = self.state.card_switch();
        let Some(off) = switch.target else {
            return Outcome::Nothing;
        };
        let Ok(found) = self.knob(Knob::DgpuDisable.name()) else {
            return self.drop_switch("this machine has no dgpu_disable".into());
        };
        if found.firmware(&self.sysfs) == Some(off) {
            let _ = self.state.save_card_switch(&CardSwitch::default());
            return Outcome::Nothing;
        }
        let functions = if off {
            match self.card_to_remove(&switch) {
                Ok(functions) => functions,
                Err(outcome) => return outcome,
            }
        } else {
            Vec::new()
        };
        // From here on a hang is possible: the next boot drops a change so marked.
        let begun = CardSwitch {
            applying: true,
            ..switch
        };
        if let Err(e) = self.state.save_card_switch(&begun) {
            return Outcome::Failed(format!("couldn't keep the state: {e}"));
        }
        for function in functions {
            let (sysfs, file) = (self.sysfs.clone(), card::remove_file(&function));
            match within(REMOVE_WITHIN, move || sysfs.write(&file, "1")) {
                Some(Ok(())) => {}
                Some(Err(e)) => {
                    return self.drop_switch(format!("couldn't remove {function}: {e}"));
                }
                None => return Outcome::Failed(format!("{function} wasn't removed within 15 s")),
            }
        }
        let (writer, sysfs) = (found.clone(), self.sysfs.clone());
        let Some(written) = within(FIRMWARE_WITHIN, move || writer.write_firmware(&sysfs, off))
        else {
            return Outcome::Failed("the firmware didn't answer within 45 s".into());
        };
        let _ = self.state.save_card_switch(&CardSwitch::default());
        // The firmware keeps the new value even when its own eject times out
        // and it answers with an error: what it reads back is what counts.
        match found.firmware(&self.sysfs) {
            Some(now) if now == off => Outcome::Applied(off),
            now => Outcome::Failed(format!("the firmware reads {now:?} ({written:?})")),
        }
    }

    /// Turning the card off: dropped with the MUX at 0 or two cards, waiting
    /// while something holds it; else its functions, to remove.
    fn card_to_remove(&self, switch: &CardSwitch) -> Result<Vec<String>, Outcome> {
        if matches!(self.get(Knob::GpuMux.name()), Ok(KnobValue::U32(0))) {
            return Err(
                self.drop_switch("the screen runs on the graphics card (gpu-mux is 0)".into())
            );
        }
        let card = match card::find(&self.sysfs) {
            Ok(Some(card)) => card,
            Ok(None) => return Ok(Vec::new()),
            Err(why) => return Err(self.drop_switch(why)),
        };
        let held = card.holders(&proc_root(&self.sysfs));
        if !held.is_empty() {
            let waiting = CardSwitch {
                held_by: held.clone(),
                ..switch.clone()
            };
            let _ = self.state.save_card_switch(&waiting);
            return Err(Outcome::Held(held));
        }
        Ok(card.functions)
    }

    fn drop_switch(&self, why: String) -> Outcome {
        let _ = self.state.save_card_switch(&CardSwitch::default());
        Outcome::Dropped(why)
    }
}

/// `/proc`, or `.proc` beside a fake tree.
fn proc_root(sysfs: &Sysfs) -> PathBuf {
    if sysfs.is_fake() {
        sysfs.root().join(".proc")
    } else {
        PathBuf::from("/proc")
    }
}

/// `work` on a thread of its own; `None` when it hasn't finished within
/// `limit` (a write stuck in the kernel stays stuck; the step says so first).
fn within<T: Send + 'static>(
    limit: Duration,
    work: impl FnOnce() -> T + Send + 'static,
) -> Option<T> {
    let (done, result) = mpsc::channel();
    thread::spawn(move || {
        let _ = done.send(work());
    });
    result.recv_timeout(limit).ok()
}
