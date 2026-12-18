//! Spaces, the overview, and live pictures (docs/compositor-ipc.md, "Spaces and
//! overview", "Live pictures").

use serde::{Deserialize, Serialize};

use super::{Ask, done};
use crate::{
    ipc::protocol::{
        Count, Done, Finite, Int, OverviewParams, Real, SpacePreviews, SpacesAnswer, WindowId,
        WindowThumbnails,
    },
    render::glass::Level,
    state::Dashi,
    wm::MAX_SPACES,
};

/// A Space's index (they are counted from 0, at most `MAX_SPACES`).
type Space = Int<0, { MAX_SPACES as i64 - 1 }>;

/// How many Spaces, whether switching follows the focused window, and the Spaces a window's
/// own activation never switches to.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SpacesParams {
    pub count: Option<Count>,
    pub follow: Option<bool>,
    pub quiet: Option<Vec<Space>>,
}

/// Where a new Space goes (the end when absent), and on which screen's row (an output's name;
/// none: the row of the Space before it).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SpaceAdd {
    pub at: Option<Count>,
    pub screen: Option<String>,
}

/// Every Space at once (`space-layout`): each made of the old Spaces it takes its windows from.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SpaceLayout {
    pub spaces: Vec<LaidSpace>,
}

/// One Space of a layout: its screen (null: the row every screen shares) and the old Spaces
/// whose windows it takes (a window of an old Space taken by several goes to the one on its screen).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct LaidSpace {
    pub from: Vec<Space>,
    pub screen: Option<String>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct OneSpace {
    pub space: Space,
}

/// Go to a Space (part of the way, following a swipe), carrying a window along.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SpaceSwitch {
    pub space: Space,
    pub progress: Option<Finite>,
    pub carry: Option<WindowId>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SpaceMove {
    pub window: WindowId,
    pub space: Space,
}

pub(crate) fn spaces(
    state: &mut Dashi,
    _: &Ask,
    params: SpacesParams,
) -> Result<SpacesAnswer, String> {
    if let Some(quiet) = params.quiet {
        state.spaces.quiet = quiet.into_iter().map(|space| space.to::<usize>()).collect();
    }
    state.configure_spaces(params.count.map(Count::to::<usize>), params.follow)
}

pub(crate) fn space_add(
    state: &mut Dashi,
    _: &Ask,
    params: SpaceAdd,
) -> Result<SpacesAnswer, String> {
    state.add_space(params.at.map(Count::to::<usize>), params.screen)
}

pub(crate) fn space_layout(
    state: &mut Dashi,
    _: &Ask,
    params: SpaceLayout,
) -> Result<SpacesAnswer, String> {
    let spaces = params
        .spaces
        .into_iter()
        .map(|laid| crate::wm::NewSpace {
            from: laid.from.into_iter().map(|s| s.to::<usize>()).collect(),
            screen: laid.screen,
        })
        .collect();
    state.lay_out_spaces(spaces)
}

pub(crate) fn space_remove(
    state: &mut Dashi,
    _: &Ask,
    params: OneSpace,
) -> Result<SpacesAnswer, String> {
    state.remove_space(params.space.to::<usize>())
}

pub(crate) fn space_switch(
    state: &mut Dashi,
    _: &Ask,
    params: SpaceSwitch,
) -> Result<SpacesAnswer, String> {
    state.switch_space(
        params.space.to::<usize>(),
        params.progress.map(Finite::get),
        params.carry.map(|carry| carry.0),
    )
}

pub(crate) fn space_move(state: &mut Dashi, _: &Ask, params: SpaceMove) -> Result<Done, String> {
    done(state.move_to_space(params.window.0, params.space.to::<usize>()))
}

pub(crate) fn overview(state: &mut Dashi, _: &Ask, params: OverviewParams) -> Result<Done, String> {
    done(state.overview_request(&params))
}

pub(crate) fn space_previews(
    state: &mut Dashi,
    _: &Ask,
    params: SpacePreviews,
) -> Result<Done, String> {
    done(state.set_space_previews(&params))
}

pub(crate) fn window_thumbnails(
    state: &mut Dashi,
    _: &Ask,
    params: WindowThumbnails,
) -> Result<Done, String> {
    done(state.set_window_thumbnails(&params))
}

/// `peek`'s params (design.html AN-5): `window` shown alone, every other window on the screens
/// drawn where it is as a pane of `outline` (a material `level`, `radius` round in points), or
/// not at all without one; no `window`, every window as it is.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Peek {
    pub window: Option<WindowId>,
    pub outline: Option<Outline>,
}

/// How the other windows are drawn while one is peeked at.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Outline {
    pub level: Level,
    pub radius: Real<0, 64_000>,
}

pub(crate) fn peek(state: &mut Dashi, _: &Ask, params: Peek) -> Result<Done, String> {
    state.set_peek(params.window.map(|window| window.0), params.outline);
    Ok(Done {})
}
