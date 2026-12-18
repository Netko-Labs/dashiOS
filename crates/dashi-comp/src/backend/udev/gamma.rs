//! Global and per-output gamma ramps. A local change belongs to this
//! connection only, so reusing a connector cannot tint a different screen.

use smithay::backend::drm::DrmDevice;
use smithay::reexports::drm::control::{Device as _, crtc};

use super::UdevData;

/// Present on outputs that accepted their initial gamma ramp.
pub(crate) struct GammaRamp;

type Tint = Option<[f64; 3]>;

fn factors(global: Tint, local: Tint) -> [f64; 3] {
    let global = global.unwrap_or([1.0; 3]);
    let local = local.unwrap_or([1.0; 3]);
    std::array::from_fn(|i| global[i] * local[i])
}

fn ramp(length: usize, factor: f64) -> Vec<u16> {
    (0..length)
        .map(|i| {
            ((i as f64 / (length - 1) as f64) * 65535.0 * factor.clamp(0.0, 1.0)).round() as u16
        })
        .collect()
}

pub(super) fn apply(
    device: &DrmDevice,
    crtc: crtc::Handle,
    global: Tint,
    local: Tint,
) -> Result<(), String> {
    let info = device.get_crtc(crtc).map_err(|e| e.to_string())?;
    let length = info.gamma_length() as usize;
    if length < 2 {
        return Err("this output has no gamma ramps".into());
    }
    let [r, g, b] = factors(global, local).map(|factor| ramp(length, factor));
    device.set_gamma(crtc, &r, &g, &b).map_err(|error| {
        tracing::warn!(%error, "setting a screen's gamma");
        error.to_string()
    })
}

impl UdevData {
    pub(crate) fn set_gamma(&mut self, name: Option<&str>, tint: Tint) -> Result<(), String> {
        let Some(name) = name else {
            self.gamma = tint;
            self.write_ramps(true);
            return Ok(());
        };
        for device in self.devices.values_mut() {
            for (&crtc, screen) in &mut device.screens {
                if screen.output.name() == name {
                    apply(device.manager.device(), crtc, self.gamma, tint)?;
                    screen.tint = tint;
                    return Ok(());
                }
            }
        }
        Err(format!("no screen named {name}"))
    }

    /// Wake may lose a ramp, including a local one with no global tint.
    pub(super) fn restore_gamma(&self) {
        self.write_ramps(false);
    }

    fn write_ramps(&self, include_neutral: bool) {
        for device in self.devices.values() {
            for (&crtc, screen) in &device.screens {
                if include_neutral || self.gamma.is_some() || screen.tint.is_some() {
                    let _ = apply(device.manager.device(), crtc, self.gamma, screen.tint);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_local_adjustment_survives_a_global_change_and_resets_independently() {
        let local = Some([0.5; 3]);
        let global = Some([1.0, 0.8, 0.6]);
        assert_eq!(factors(global, local), [0.5, 0.4, 0.3]);
        assert_eq!(factors(global, None), [1.0, 0.8, 0.6]);
        assert_eq!(factors(None, local), [0.5; 3]);
        assert_eq!(factors(None, None), [1.0; 3]);
    }

    #[test]
    fn a_dimmed_ramp_keeps_black_and_the_correct_endpoint() {
        for length in [2, 256, 1024] {
            let strip = ramp(length, 0.5);
            assert_eq!(strip[0], 0);
            assert_eq!(strip[length - 1], 32768);
            assert!(strip.windows(2).all(|pair| pair[0] <= pair[1]));
            assert_eq!(ramp(length, 1.0)[length - 1], u16::MAX);
        }
    }
}
