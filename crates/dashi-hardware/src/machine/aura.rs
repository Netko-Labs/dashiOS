//! Single-zone Aura on the G14. The controller shares a USB id with the
//! lid light but uses a different report. Only a known keyboard with that
//! OUTPUT report can be written. No raw messages cross the bus.

use super::{Machine, OpError};
use crate::slash::device;
use serde::{Deserialize, Serialize};
use std::{fs, io};

const ID: u8 = 0x5d;
// This keyboard's HID descriptor specifies 127 bytes plus the report id.
const LENGTH: usize = 128;
type Packet = [u8; LENGTH];

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "kebab-case")]
enum Effect {
    Static = 0,
    Breathe = 1,
    RainbowCycle = 2,
    RainbowWave = 3,
    Pulse = 10,
}
#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Speed {
    Slow = 0xe1,
    Medium = 0xeb,
    Fast = 0xf5,
}
#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Direction {
    Right = 0,
    Left = 1,
    Up = 2,
    Down = 3,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Aura {
    mode: Effect,
    primary: [u8; 3],
    secondary: [u8; 3],
    speed: Speed,
    direction: Direction,
}

/// Check the report id, size and count on an actual output, not an input or
/// feature. Unknown lengths, truncated items and long items fail closed.
fn supports(mut descriptor: &[u8]) -> bool {
    let (mut id, mut size, mut count) = (0, 0, 0);
    while let Some((&prefix, rest)) = descriptor.split_first() {
        if prefix == 0xfe {
            return false;
        }
        let n = [0, 1, 2, 4][usize::from(prefix & 3)];
        let Some((value, tail)) = rest.split_at_checked(n) else {
            return false;
        };
        let number = value
            .iter()
            .rev()
            .fold(0u32, |acc, &b| (acc << 8) | u32::from(b));
        match prefix & 0xfc {
            0x84 => id = number,
            0x74 => size = number,
            0x94 => count = number,
            0x90 if id == u32::from(ID) => return size == 8 && count == 127 && number & 1 == 0,
            _ => {}
        }
        descriptor = tail;
    }
    false
}

fn messages(settings: Aura) -> [Packet; 3] {
    let command = |op| {
        let mut p = [0; LENGTH];
        p[0] = ID;
        p[1] = op;
        p
    };
    // Zone 0 covers the keyboard. Commit the effect, then apply it.
    let mut effect = command(0xb3);
    effect[3] = settings.mode as u8;
    effect[4..7].copy_from_slice(&settings.primary);
    effect[7] = settings.speed as u8;
    effect[8] = settings.direction as u8;
    effect[10..13].copy_from_slice(&settings.secondary);
    [effect, command(0xb5), command(0xb4)]
}

fn error(e: io::Error) -> OpError {
    OpError::Io(format!("keyboard lighting: {e}"))
}

impl Machine {
    pub(super) fn aura_node(&self) -> Option<String> {
        let lighting = self.model.as_ref()?.lighting.as_ref()?;
        let (vendor, product) = device::parse_usb_id(&lighting.aura.as_ref()?.usb)?;
        if !lighting.keyboard.as_ref()?.rgb || (vendor, product) != (0x0b05, 0x19b6) {
            return None;
        }
        let node = device::find(&self.sysfs, vendor, product, ID)?;
        let descriptor = self
            .sysfs
            .read_bytes(&format!("class/hidraw/{node}/device/report_descriptor"))?;
        supports(&descriptor).then_some(node)
    }

    pub(super) fn saved_aura(&self) -> Option<Aura> {
        let text = fs::read(self.state.dir().join("aura.json")).ok()?;
        serde_json::from_slice(&text).ok()
    }

    fn send_aura(&self, settings: Aura) -> Result<(), OpError> {
        let node = self
            .aura_node()
            .ok_or_else(|| OpError::NoDevice("No supported RGB keyboard".into()))?;
        let mut device = device::open(&self.sysfs, &node).map_err(error)?;
        for message in messages(settings) {
            device.write(&message).map_err(error)?;
        }
        Ok(())
    }

    pub(crate) fn set_aura(&self, text: &str) -> Result<String, OpError> {
        if text.len() > 512 {
            return Err(OpError::Invalid("Keyboard setting too large".into()));
        }
        let settings: Aura = serde_json::from_str(text)
            .map_err(|_| OpError::Invalid("Invalid keyboard effect".into()))?;
        let saved =
            serde_json::to_string(&settings).map_err(|e| OpError::Invalid(e.to_string()))?;
        let dir = self.state.dir();
        fs::create_dir_all(dir).map_err(error)?;
        let tmp = dir.join("aura.json.tmp");
        fs::write(&tmp, &saved).map_err(error)?;
        if let Err(e) = self.send_aura(settings) {
            let _ = fs::remove_file(&tmp);
            return Err(e);
        }
        fs::rename(tmp, dir.join("aura.json")).map_err(error)?;
        Ok(saved)
    }

    /// No implicit default. Leave firmware lighting untouched until the
    /// person sets it, including on a service restart or a wake.
    pub(crate) fn restore_aura(&self) -> bool {
        let Some(effect) = self.saved_aura() else {
            return false;
        };
        self.send_aura(effect).is_ok()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sysfs::{Sysfs, testing::TempTree};

    const BREATHE: &str = r#"{"mode":"breathe","primary":[1,2,3],"secondary":[4,5,6],"speed":"fast","direction":"right"}"#;
    const DESCRIPTOR: &[u8] = &[0x85, ID, 0x75, 8, 0x95, 127, 0xb1, 0, 0x91, 2];

    #[test]
    fn only_a_matching_keyboard_output_qualifies() {
        assert!(supports(DESCRIPTOR));
        for input in [
            &DESCRIPTOR[..8],
            &DESCRIPTOR[..9],
            &[0x85, ID, 0x75, 8, 0x95, 63, 0x91, 2],
            &[0x85, 0x5a, 0x75, 8, 0x95, 127, 0x91, 2],
        ] {
            assert!(!supports(input));
        }
    }

    #[test]
    fn keyboard_messages_are_fixed_width_and_checked() {
        let setting: Aura = serde_json::from_str(BREATHE).unwrap();
        let [effect, set, apply] = messages(setting);
        assert_eq!(
            &effect[..13],
            &[ID, 0xb3, 0, 1, 1, 2, 3, 0xf5, 0, 0, 4, 5, 6]
        );
        assert!(effect[13..].iter().all(|&b| b == 0));
        assert_eq!(set[..2], [ID, 0xb5]);
        assert_eq!(apply[..2], [ID, 0xb4]);
        for bad in [
            BREATHE.replace("breathe", "custom"),
            BREATHE.replace("1,2,3", "1,2,256"),
            BREATHE.replace("fast", "turbo"),
            BREATHE.replace('{', r#"{"report":22,"#),
        ] {
            assert!(serde_json::from_str::<Aura>(&bad).is_err());
        }
    }

    #[test]
    fn only_an_explicit_successful_effect_is_restored() {
        let tree = TempTree::fixture("ga403wr");
        let models = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/models");
        let machine = Machine::open(Sysfs::fake(&tree.path), &models);
        assert!(machine.set_aura(BREATHE).is_err());
        assert!(machine.saved_aura().is_none());
        fs::write(
            tree.path
                .join("class/hidraw/hidraw5/device/report_descriptor"),
            DESCRIPTOR,
        )
        .unwrap();
        assert_eq!(machine.describe()["lighting"]["aura"], true);
        assert!(!machine.restore_aura());
        assert!(machine.set_aura(BREATHE).is_ok());
        assert_eq!(
            machine.describe()["lighting"]["auraSettings"]["mode"],
            "breathe"
        );
        assert!(machine.set_aura("invalid").is_err());
        assert!(machine.restore_aura());
        let packets = tree.read(".dashi-hardware/slash-hidraw5.log");
        assert_eq!(packets.lines().count(), 6);
        assert!(
            packets
                .lines()
                .all(|line| line.split_whitespace().count() == LENGTH)
        );
    }
}
