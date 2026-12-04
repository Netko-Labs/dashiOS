//! Protocols smithay does not carry (or not as Dashi needs them): Dashi's own
//! (crates/dashi-comp/protocols/), wlr's, the ext capture family, and KDE's
//! server-decoration from Dashi's own clean-room definition (no LGPL: D1284).

pub(crate) mod background_effect;
pub(crate) mod dashi_chrome;
pub(crate) mod dashi_glass;
pub(crate) mod foreign_toplevel;
pub(crate) mod image_capture;
pub(crate) mod screencopy;
pub(crate) mod server_decoration;
pub(crate) mod toplevel_list;
pub(crate) mod xdg_foreign;
