//! `DASHI_VIRTUAL_SCREENS=1920x1080@60,1280x1024`: the virtual screens, left to right.

use smithay::output::Mode;

use crate::backend::winit::virtual_size;

const DEFAULT: &str = "1920x1080";
const DEFAULT_HZ: i32 = 60;
const MAX_SCREENS: usize = 4;

/// The screens' modes, or what is wrong with `text`.
pub(super) fn screens(text: Option<&str>) -> Result<Vec<Mode>, String> {
    let modes = text
        .unwrap_or(DEFAULT)
        .split(',')
        .map(|screen| mode(screen).ok_or_else(|| format!("DASHI_VIRTUAL_SCREENS: {screen:?}")))
        .collect::<Result<Vec<_>, _>>()?;
    if modes.len() > MAX_SCREENS {
        return Err(format!("DASHI_VIRTUAL_SCREENS: {MAX_SCREENS} at most"));
    }
    Ok(modes)
}

fn mode(text: &str) -> Option<Mode> {
    let (size, hz) = match text.split_once('@') {
        Some((size, hz)) => (size, hz.trim().parse().ok()?),
        None => (text, DEFAULT_HZ),
    };
    let size = virtual_size(size)?;
    (1..=240).contains(&hz).then_some(Mode {
        size,
        refresh: hz * 1_000,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn listed(text: Option<&str>) -> Vec<(i32, i32, i32)> {
        screens(text)
            .expect("good screens")
            .into_iter()
            .map(|mode| (mode.size.w, mode.size.h, mode.refresh))
            .collect()
    }

    #[test]
    fn screens_are_sizes_with_a_refresh_or_not() {
        assert_eq!(listed(None), [(1920, 1080, 60_000)]);
        assert_eq!(
            listed(Some("1280x800@30, 1280x1024")),
            [(1280, 800, 30_000), (1280, 1024, 60_000)]
        );
    }

    #[test]
    fn a_bad_list_is_refused_with_the_screen_that_is_wrong() {
        for bad in ["", "1920", "1920x1080@0", "1920x1080@x", "1280x800,"] {
            assert!(screens(Some(bad)).is_err(), "{bad}");
        }
        assert!(screens(Some("800x600,800x600,800x600,800x600,800x600")).is_err());
    }
}
