//! The controls Dashi may change on a monitor: a fixed allowlist of named
//! VCP codes. A caller names a control, never a code, and only what the
//! monitor's own capabilities offer is changed: continuous values are
//! clamped to the monitor's maximum, enumerated ones checked against its
//! list. Factory resets, saving, power, the firmware's codes and every
//! maker's own (0xE0 to 0xFF) are not on the list, so they are never written.

/// A control on the allowlist.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub(crate) enum Control {
    Brightness,
    Contrast,
    ColourPreset,
    Volume,
    Mute,
    Input,
    Sharpness,
    Saturation,
    PictureMode,
}

/// How a control's value is given.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Kind {
    /// 0 to the monitor's maximum.
    Continuous,
    /// One of the values the monitor lists.
    Enumerated,
}

/// Codes never written, whatever asks: the factory resets (04, 05, 06, 08),
/// power (D6), the firmware's (C6 application key, C8 controller, C9
/// firmware level, DF VCP version), and every maker's own (E0 to FF).
/// Save Current Settings is a command (0x0C), which `packet` cannot frame.
pub(crate) fn forbidden(code: u8) -> bool {
    matches!(
        code,
        0x04 | 0x05 | 0x06 | 0x08 | 0xC6 | 0xC8 | 0xC9 | 0xD6 | 0xDF
    ) || code >= 0xE0
}

impl Control {
    pub(crate) const ALL: [Control; 9] = [
        Control::Brightness,
        Control::Contrast,
        Control::ColourPreset,
        Control::Volume,
        Control::Mute,
        Control::Input,
        Control::Sharpness,
        Control::Saturation,
        Control::PictureMode,
    ];

    pub(crate) fn code(self) -> u8 {
        match self {
            Control::Brightness => 0x10,
            Control::Contrast => 0x12,
            Control::ColourPreset => 0x14,
            Control::Volume => 0x62,
            Control::Mute => 0x8D,
            Control::Input => 0x60,
            Control::Sharpness => 0x87,
            Control::Saturation => 0x8A,
            Control::PictureMode => 0xDC,
        }
    }

    /// The name callers use (docs/hardware.md, "Monitors").
    pub(crate) fn name(self) -> &'static str {
        match self {
            Control::Brightness => "brightness",
            Control::Contrast => "contrast",
            Control::ColourPreset => "colour-preset",
            Control::Volume => "volume",
            Control::Mute => "mute",
            Control::Input => "input",
            Control::Sharpness => "sharpness",
            Control::Saturation => "saturation",
            Control::PictureMode => "picture-mode",
        }
    }

    pub(crate) fn kind(self) -> Kind {
        match self {
            Control::Brightness
            | Control::Contrast
            | Control::Volume
            | Control::Sharpness
            | Control::Saturation => Kind::Continuous,
            Control::ColourPreset | Control::Mute | Control::Input | Control::PictureMode => {
                Kind::Enumerated
            }
        }
    }

    pub(crate) fn from_code(code: u8) -> Option<Control> {
        Control::ALL.into_iter().find(|c| c.code() == code)
    }

    pub(crate) fn from_name(name: &str) -> Option<Control> {
        Control::ALL.into_iter().find(|c| c.name() == name)
    }

    /// The values an enumerated control takes when the capabilities list
    /// none: MCCS defines mute's (1 on, 2 off); the others need the list.
    fn default_choices(self) -> &'static [u16] {
        match self {
            Control::Mute => &[1, 2],
            _ => &[],
        }
    }
}

/// What the monitor said of one control: its maximum and value (Get VCP),
/// and the values its capabilities list.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Offered {
    pub(crate) max: u16,
    pub(crate) value: u16,
    pub(crate) choices: Vec<u16>,
}

impl Offered {
    pub(crate) fn new(control: Control, max: u16, value: u16, listed: Option<&[u16]>) -> Self {
        let choices = match control.kind() {
            Kind::Continuous => Vec::new(),
            Kind::Enumerated => match listed {
                Some(list) if !list.is_empty() => list.to_vec(),
                _ => control.default_choices().to_vec(),
            },
        };
        Offered {
            max,
            value,
            choices,
        }
    }
}

/// The value to write for `asked`: clamped to 0..=max, or one of the
/// listed values.
pub(crate) fn checked(control: Control, offered: &Offered, asked: i64) -> Result<u16, String> {
    match control.kind() {
        Kind::Continuous => Ok(asked.clamp(0, i64::from(offered.max)) as u16),
        Kind::Enumerated => u16::try_from(asked)
            .ok()
            .filter(|value| offered.choices.contains(value))
            .ok_or_else(|| {
                format!(
                    "{}: {asked} is not one of the monitor's values {:?}",
                    control.name(),
                    offered.choices
                )
            }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nothing_on_the_allowlist_is_forbidden() {
        for control in Control::ALL {
            assert!(!forbidden(control.code()), "{}", control.name());
        }
        for code in [0x04, 0x05, 0x06, 0x08, 0xD6, 0xC9, 0xDF, 0xE0, 0xF3, 0xFF] {
            assert!(Control::from_code(code).is_none(), "{code:02X}");
        }
    }

    #[test]
    fn continuous_values_are_clamped_and_enumerated_ones_checked() {
        let brightness = Offered::new(Control::Brightness, 100, 80, None);
        assert_eq!(checked(Control::Brightness, &brightness, 140), Ok(100));
        assert_eq!(checked(Control::Brightness, &brightness, -5), Ok(0));
        let input = Offered::new(Control::Input, 26, 26, Some(&[0x11, 0x12, 0x0F, 0x1A]));
        assert_eq!(checked(Control::Input, &input, 0x0F), Ok(0x0F));
        assert!(checked(Control::Input, &input, 0x10).is_err());
        let preset = Offered::new(Control::ColourPreset, 11, 11, None);
        assert!(checked(Control::ColourPreset, &preset, 5).is_err());
        let mute = Offered::new(Control::Mute, 2, 2, None);
        assert_eq!(checked(Control::Mute, &mute, 1), Ok(1));
    }
}
