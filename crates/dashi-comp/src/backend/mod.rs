//! Where the compositor's screens come from. The rest of the compositor sees
//! outputs in the space, and asks the backend only to import client buffers.
//!
//! - `winit`: a window in another compositor (development, `vm/nested-session`)
//! - `headless`: no screens drawn; IPC and protocol tests
//! - `virtual`: screens in memory, pictures on demand; a session with no GPU (agents' machines)
//! - `udev`: DRM/KMS and libinput on a seat of its own

pub(crate) mod headless;
pub(crate) mod udev;
pub(crate) mod virtual_screen;
pub(crate) mod winit;

mod in_use;

pub(crate) use in_use::{
    BACKGROUND, Backend, capture, capture_mirror, hold, import_dmabuf, read_held,
};

/// Something but a frame woke the event loop: sleeping screens look again (wakes.rs).
pub(crate) fn wake_screens(
    state: &mut crate::state::Dashi,
    woke: crate::wakes::Woke,
    aimed: &[String],
) {
    match state.backend {
        Backend::Udev(_) => udev::wake_screens(state, woke, aimed),
        Backend::Virtual(_) => virtual_screen::wake_screens(state, woke, aimed),
        Backend::Winit(_) | Backend::Headless | Backend::None => {}
    }
}
