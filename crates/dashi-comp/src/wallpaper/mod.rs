//! What the desktop shows behind everything: a picture or a video the shell
//! names (docs/compositor-ipc.md, `wallpaper`); true black until it names one.
//! Pictures decode and animate on a thread and videos play in GStreamer's, so neither
//! holds up a frame; the wallpaper that was there stays until the new one is
//! ready, then the shell hears `wallpaper {path, ok}`.

mod fit;
mod layer;
mod motion;
mod set;
mod video;

pub(crate) use fit::Mode;
pub(crate) use layer::Wallpaper;
pub(crate) use motion::Scene;
