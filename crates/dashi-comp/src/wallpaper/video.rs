//! Video wallpapers, played by the compositor itself with GStreamer: decoded
//! (in hardware when VA-API is there, through `decodebin`), converted to RGBA
//! no wider than 1920 pixels, looped, and silent. Frames come to the event loop
//! through a channel that holds one. A late frame is dropped if the previous
//! frame is still waiting for the compositor.

use std::path::Path;

use gstreamer::{self as gst, prelude::*};
use gstreamer_app::{AppSink, AppSinkCallbacks};
use gstreamer_video::{VideoFrameExt, VideoFrameRef, VideoInfo};
use smithay::reexports::calloop::channel::{Sender, SyncSender};

/// A decoded frame: straight RGBA, tightly packed rows.
pub(crate) struct Frame {
    pub width: i32,
    pub height: i32,
    pub rgba: Vec<u8>,
}

pub(crate) struct Player {
    pipeline: gst::Element,
}

impl Player {
    pub(crate) fn start(
        path: &Path,
        frames: SyncSender<Frame>,
        errors: Sender<String>,
        paused: bool,
    ) -> Result<Self, String> {
        gst::init().map_err(|error| format!("GStreamer: {error}"))?;
        let uri = gst::glib::filename_to_uri(path, None).map_err(|error| error.to_string())?;

        let sink = AppSink::builder()
            .caps(
                &gst::Caps::builder("video/x-raw")
                    .field("format", "RGBA")
                    .field("width", gst::IntRange::new(1, 1920))
                    .field("pixel-aspect-ratio", gst::Fraction::new(1, 1))
                    .build(),
            )
            .max_buffers(1)
            .drop(true)
            .build();
        // A paused pipeline delivers the first frame through preroll alone.
        let preroll = frames.clone();
        sink.set_callbacks(
            AppSinkCallbacks::builder()
                .new_preroll(move |sink| deliver(sink.pull_preroll(), &preroll))
                .new_sample(move |sink| deliver(sink.pull_sample(), &frames))
                .build(),
        );

        let convert = gst::parse::bin_from_description("videoconvert ! videoscale", true)
            .map_err(|error| error.to_string())?;
        let video_sink = gst::Bin::new();
        video_sink
            .add_many([convert.upcast_ref::<gst::Element>(), sink.upcast_ref()])
            .map_err(|error| error.to_string())?;
        convert.link(&sink).map_err(|error| error.to_string())?;
        let pad = convert.static_pad("sink").ok_or("no sink pad")?;
        video_sink
            .add_pad(&gst::GhostPad::with_target(&pad).map_err(|error| error.to_string())?)
            .map_err(|error| error.to_string())?;

        let pipeline = gst::ElementFactory::make("playbin")
            .property("uri", uri.as_str())
            .property("video-sink", &video_sink)
            // Only the picture: sound and subtitles are never decoded.
            .property_from_str("flags", "video+deinterlace")
            .build()
            .map_err(|error| format!("GStreamer's playbin is missing: {error}"))?;

        watch_playback(&pipeline, errors)?;
        let player = Self { pipeline };
        player
            .pipeline
            .set_state(playback(paused))
            .map_err(|_| "the video does not play".to_string())?;
        Ok(player)
    }

    pub(crate) fn set_paused(&self, paused: bool) {
        let _ = self.pipeline.set_state(playback(paused));
    }
}

/// Loops the movie and reports its errors. The first round plays to its end;
/// the seek back asks for a segment, so every later round ends in `SegmentDone`
/// and goes on from frame one in the same decoder, without a flush or a gap.
/// Queueing the movie in `about-to-finish` built a decoder for each round, and
/// some stalled for ten seconds (D1830).
///
/// Keep the handler's lifetime tied to the player. A thread waiting on an
/// empty bus can stay blocked after GStreamer has flushed it on shutdown.
fn watch_playback(pipeline: &gst::Element, errors: Sender<String>) -> Result<(), String> {
    let looping = pipeline.downgrade();
    let bus = pipeline.bus().ok_or("no bus")?;
    bus.set_sync_handler(move |_, message| {
        let flags = match message.view() {
            gst::MessageView::Error(error) => {
                let _ = errors.send(error.error().to_string());
                None
            }
            gst::MessageView::Eos(_) => Some(gst::SeekFlags::FLUSH | gst::SeekFlags::SEGMENT),
            gst::MessageView::SegmentDone(_) => Some(gst::SeekFlags::SEGMENT),
            _ => None,
        };
        // Seek outside the streaming callback.
        if let Some((pipeline, flags)) = looping.upgrade().zip(flags) {
            pipeline.call_async(move |pipeline| {
                let _ = pipeline.seek(
                    1.0,
                    flags,
                    gst::SeekType::Set,
                    gst::ClockTime::ZERO,
                    gst::SeekType::None,
                    gst::ClockTime::NONE,
                );
            });
        }
        gst::BusSyncReply::Drop
    });
    Ok(())
}

fn playback(paused: bool) -> gst::State {
    if paused {
        gst::State::Paused
    } else {
        gst::State::Playing
    }
}

/// Drop a late sample if the compositor still has a frame to show.
fn deliver(
    sample: Result<gst::Sample, gst::glib::BoolError>,
    frames: &SyncSender<Frame>,
) -> Result<gst::FlowSuccess, gst::FlowError> {
    let sample = sample.map_err(|_| gst::FlowError::Eos)?;
    let info = sample
        .caps()
        .and_then(|caps| VideoInfo::from_caps(caps).ok())
        .ok_or(gst::FlowError::NotNegotiated)?;
    let buffer = sample.buffer().ok_or(gst::FlowError::Error)?;
    let frame = VideoFrameRef::from_buffer_ref_readable(buffer, &info)
        .map_err(|_| gst::FlowError::Error)?;
    let _ = frames.try_send(pack(&frame, info.width() as usize, info.height() as usize));
    Ok(gst::FlowSuccess::Ok)
}

impl Drop for Player {
    fn drop(&mut self) {
        // Nobody hears a player that goes: stopping mid-read, a demuxer now and then reports an error.
        if let Some(bus) = self.pipeline.bus() {
            bus.unset_sync_handler();
        }
        let _ = self.pipeline.set_state(gst::State::Null);
    }
}

/// A frame's rows without the stride's padding.
fn pack(frame: &VideoFrameRef<&gst::BufferRef>, width: usize, height: usize) -> Frame {
    let stride = frame.plane_stride()[0] as usize;
    let data = frame.plane_data(0).unwrap_or_default();
    let mut rgba = Vec::with_capacity(width * height * 4);
    for row in 0..height {
        let start = row * stride;
        rgba.extend_from_slice(data.get(start..start + width * 4).unwrap_or(&[]));
    }
    Frame {
        width: width as i32,
        height: height as i32,
        rgba,
    }
}

#[cfg(test)]
mod tests {
    use std::{
        path::Path,
        time::{Duration, Instant},
    };

    use gstreamer::{self as gst, prelude::*};
    use smithay::reexports::calloop::{
        EventLoop,
        channel::{self, Event},
    };

    use super::Player;

    /// The names of the decoders at work: a new one gets a new number.
    fn decoders(pipeline: &gst::Pipeline) -> Vec<String> {
        let kind = gst::ElementFactoryType::DECODER;
        pipeline
            .iterate_recurse()
            .into_iter()
            .filter_map(Result::ok)
            .filter(|element| element.factory().is_some_and(|made| made.has_type(kind)))
            .map(|element| element.name().to_string())
            .collect()
    }

    #[test]
    fn the_video_repeats_in_one_decoder_and_releases_its_bus_when_replaced() {
        let video = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/loop.webm");
        let (frames, pictures) = channel::sync_channel(1);
        let (errors, reports) = channel::channel();
        let player = Player::start(&video, frames, errors, true).unwrap();
        // Play the eight-frame fixture as fast as it decodes, without a wall clock.
        let pipeline = player.pipeline.downcast_ref::<gst::Pipeline>().unwrap();
        pipeline.use_clock(None::<&gst::Clock>);
        let mut events = EventLoop::<(usize, bool)>::try_new().unwrap();
        events
            .handle()
            .insert_source(pictures, |event, _, (seen, _)| {
                if let Event::Msg(_) = event {
                    *seen += 1;
                }
            })
            .unwrap();
        events
            .handle()
            .insert_source(reports, |event, _, (_, closed)| match event {
                Event::Msg(error) => panic!("unexpected playback error: {error}"),
                Event::Closed => *closed = true,
            })
            .unwrap();

        let mut state = (0, false);
        // Generous: the RPM build runs this beside other heavy jobs.
        let deadline = Instant::now() + Duration::from_secs(10);
        let mut dispatch = |state: &mut (usize, bool), until: Instant| {
            let remaining = until.saturating_duration_since(Instant::now());
            events.dispatch(remaining, state).unwrap();
            assert!(
                Instant::now() < deadline,
                "timed out waiting for the video or its bus to close"
            );
        };
        while state.0 == 0 {
            dispatch(&mut state, deadline);
        }
        // Paused, it stays on that frame.
        let still = Instant::now() + Duration::from_millis(200);
        while Instant::now() < still {
            dispatch(&mut state, still);
        }
        assert_eq!(state, (1, false), "one paused frame");
        let first = decoders(pipeline);
        assert!(!first.is_empty());
        player.set_paused(false);
        while state.0 < 40 {
            dispatch(&mut state, deadline);
        }
        assert_eq!(decoders(pipeline), first, "every round in the same decoder");
        // A blocked bus reader used to retain the last error sender forever.
        drop(player);
        while !state.1 {
            dispatch(&mut state, deadline);
        }
    }
}
