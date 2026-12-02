//! `window-rings`: a ring of the shell's colour just outside each window it
//! names, whatever has the keyboard (docs/compositor-ipc.md; design.html,
//! "Your turn"): the window an agent handed to the person and waits on, ringed
//! in attention's pink until Done. The whole list each time: a window left out
//! has none. Params are untrusted: each is range-checked, and a bad list
//! changes nothing. Which window, and the colour, are the shell's.

use serde::{Deserialize, Serialize};

use super::style::{Line, hex};
use crate::{
    ipc::protocol::{Real, WindowId},
    wm,
};

/// At most this many windows ringed at once (one for each agent that waits).
pub(crate) const MOST_RINGS: usize = 16;

/// A ring's width, 0.5 to 8.
type RingWidth = Real<500, 8000>;

/// `window-rings`'s params: every ring, the whole list each time (`[]`: none).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct WindowRings {
    pub rings: Vec<RingParams>,
}

/// One window's ring: its colour (`#rrggbb` or `#rrggbbaa`) and width.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct RingParams {
    pub window: WindowId,
    pub color: String,
    pub width: RingWidth,
}

/// Each named window's ring, or why the list was refused.
pub(crate) fn parse(params: &WindowRings) -> Result<Vec<(wm::WindowId, Line)>, String> {
    if params.rings.len() > MOST_RINGS {
        return Err(format!("`rings` must be at most {MOST_RINGS}"));
    }
    params
        .rings
        .iter()
        .map(|ring| {
            let color = hex(&ring.color).ok_or("`color` must be #rrggbb or #rrggbbaa")?;
            Ok((
                ring.window.0,
                Line {
                    color,
                    width: ring.width.get(),
                },
            ))
        })
        .collect()
}

/// Window `id`'s ring among `rings`, if the shell named it.
pub(crate) fn ring_of(rings: &[(wm::WindowId, Line)], id: wm::WindowId) -> Option<Line> {
    rings
        .iter()
        .find(|(window, _)| *window == id)
        .map(|(_, line)| *line)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    fn parse(value: Value) -> Result<Vec<(wm::WindowId, Line)>, String> {
        super::parse(&crate::ipc::protocol::read(value)?)
    }

    #[test]
    fn a_ring_for_each_window_named() {
        let rings = parse(json!({"rings": [{"window": 7, "color": "#CE1FC1", "width": 2.5}]}))
            .expect("a good list");
        assert_eq!(rings.len(), 1);
        let ring = ring_of(&rings, 7).expect("window 7's ring");
        assert_eq!(ring.width, 2.5);
        assert_eq!((ring.color[0] * 255.0).round(), 206.0);
        assert!(ring.shows());
        assert_eq!(ring_of(&rings, 8), None);
        assert_eq!(parse(json!({"rings": []})), Ok(Vec::new()));
    }

    #[test]
    fn refuses_what_is_out_of_range() {
        let ring = |window: Value, color: &str, width: Value| json!({"window": window, "color": color, "width": width});
        let many: Vec<Value> = (1..=17)
            .map(|id| ring(json!(id), "#000000", json!(2)))
            .collect();
        let bad = [
            json!({}),
            json!({"rings": [ring(json!(0), "#000000", json!(2))]}),
            json!({"rings": [ring(json!(3), "pink", json!(2))]}),
            json!({"rings": [ring(json!(3), "#000000", json!(0.2))]}),
            json!({"rings": [ring(json!(3), "#000000", json!(9))]}),
            json!({"rings": [{"window": 3, "color": "#000000"}]}),
            json!({"rings": many}),
        ];
        for value in bad {
            assert!(parse(value.clone()).is_err(), "{value}");
        }
    }
}
