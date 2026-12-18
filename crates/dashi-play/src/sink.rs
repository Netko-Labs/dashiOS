//! Where a film's picture goes: converted to BGRA and scaled by GStreamer on a few threads, then handed, frame by
//! frame, to whoever asked. The size is the caps filter's: none at first, so the first frame says how large the
//! picture is in square pixels; then the size it has fitted in the box.

use std::sync::{Arc, Mutex};

use gstreamer::{self as gst, prelude::*};
use gstreamer_app::{AppSink, AppSinkCallbacks};
use gstreamer_video::{VideoFrameExt, VideoFrameRef, VideoInfo};

use crate::slot::Pixels;

/// The threads that convert and scale: a 1080p frame is split among them.
const THREADS: u32 = 4;

/// BGRA with square pixels, at `size` when there is one.
pub(crate) fn caps(size: Option<(u32, u32)>) -> gst::Caps {
    let caps = gst::Caps::builder("video/x-raw")
        .field("format", "BGRA")
        .field("pixel-aspect-ratio", gst::Fraction::new(1, 1));
    match size {
        Some((width, height)) => caps
            .field("width", width.min(i32::MAX as u32) as i32)
            .field("height", height.min(i32::MAX as u32) as i32)
            .build(),
        None => caps.build(),
    }
}

/// A frame as the sink hands it over: its size, and its pixels while the call lasts.
pub(crate) struct Shown<'a> {
    pub width: u32,
    pub height: u32,
    pub pixels: Pixels<'a>,
}

/// The sink, and the caps filter that sets its frames' size. `on_time`: frames come when they are due and late ones
/// are left out; otherwise every frame comes as fast as it is decoded (the measure, a still).
pub(crate) fn video_sink<F>(on_time: bool, take: F) -> Result<(gst::Element, gst::Element), String>
where
    F: FnMut(&Shown<'_>) + Send + 'static,
{
    let said = |error: gst::glib::BoolError| error.to_string();
    let threads = std::thread::available_parallelism()
        .map_or(1, |cores| cores.get() as u32)
        .min(THREADS);
    let scale = gst::ElementFactory::make("videoconvertscale")
        .property("n-threads", threads)
        .build()
        .map_err(said)?;
    let filter = gst::ElementFactory::make("capsfilter")
        .property("caps", caps(None))
        .build()
        .map_err(said)?;
    let sink = AppSink::builder()
        .max_buffers(1)
        .drop(on_time)
        .sync(on_time)
        .qos(on_time)
        .enable_last_sample(false)
        .build();
    // One closure, two callbacks: a paused film's frame comes as its preroll.
    let take = Arc::new(Mutex::new(take));
    let preroll = Arc::clone(&take);
    sink.set_callbacks(
        AppSinkCallbacks::builder()
            .new_preroll(move |sink| deliver(sink.pull_preroll(), &preroll))
            .new_sample(move |sink| deliver(sink.pull_sample(), &take))
            .build(),
    );
    let bin = gst::Bin::new();
    bin.add_many([&scale, &filter, sink.upcast_ref()])
        .map_err(said)?;
    gst::Element::link_many([&scale, &filter, sink.upcast_ref()]).map_err(said)?;
    let pad = scale
        .static_pad("sink")
        .ok_or("the scaler has no sink pad")?;
    bin.add_pad(&gst::GhostPad::with_target(&pad).map_err(said)?)
        .map_err(said)?;
    Ok((bin.upcast(), filter))
}

fn deliver<F: FnMut(&Shown<'_>)>(
    sample: Result<gst::Sample, gst::glib::BoolError>,
    take: &Mutex<F>,
) -> Result<gst::FlowSuccess, gst::FlowError> {
    let sample = sample.map_err(|_| gst::FlowError::Eos)?;
    let info = sample
        .caps()
        .and_then(|caps| VideoInfo::from_caps(caps).ok())
        .ok_or(gst::FlowError::NotNegotiated)?;
    let buffer = sample.buffer().ok_or(gst::FlowError::Error)?;
    let frame = VideoFrameRef::from_buffer_ref_readable(buffer, &info)
        .map_err(|_| gst::FlowError::Error)?;
    let data = frame.plane_data(0).map_err(|_| gst::FlowError::Error)?;
    let stride = usize::try_from(frame.plane_stride()[0]).map_err(|_| gst::FlowError::Error)?;
    let mut take = take.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    take(&Shown {
        width: info.width(),
        height: info.height(),
        pixels: Pixels { data, stride },
    });
    Ok(gst::FlowSuccess::Ok)
}
