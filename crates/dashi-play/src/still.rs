//! `dashi-play still`: one frame of a film as a JPEG, and what the film is (how long, how large, whether its picture
//! can be decoded here), for the app's tiles. The frame is a tenth of the way in, where a film has left its titles.

use std::path::Path;

use gstreamer::{self as gst, prelude::*};
use gstreamer_app::AppSink;
use gstreamer_video::VideoInfo;

use crate::{
    fit::{Picture, within},
    protocol::Still,
    said::decoder,
};

/// How long a film may take to show its first frame, and a frame to be written.
const PATIENCE: gst::ClockTime = gst::ClockTime::from_seconds(15);
/// How far in the frame is taken, and the least a film must last to be sought in at all.
const INTO: f64 = 0.1;
const LEAST: gst::ClockTime = gst::ClockTime::from_seconds(2);

/// Waits for the film to stand at a frame. `Err`: what it needs to, when GStreamer named it.
fn settled(bus: &gst::Bus) -> Result<(), Option<String>> {
    loop {
        let Some(message) = bus.timed_pop(PATIENCE) else {
            return Err(None);
        };
        match message.view() {
            gst::MessageView::AsyncDone(_) => return Ok(()),
            gst::MessageView::Eos(_) | gst::MessageView::Error(_) => return Err(None),
            gst::MessageView::Element(element) => {
                if let Some(missing) = element
                    .structure()
                    .filter(|said| said.name() == "missing-plugin")
                {
                    return Err(Some(decoder(missing)));
                }
            }
            _ => {}
        }
    }
}

/// The film at `path`; its frame, no wider than `most`, written to `out` when one is given.
pub(crate) fn still(path: &Path, out: Option<&Path>, most: u32) -> Still {
    let nothing = Still {
        playable: false,
        needs: None,
        length: None,
        width: None,
        height: None,
        written: false,
    };
    // A path as it was typed: GStreamer wants it whole.
    let Some(uri) = std::path::absolute(path)
        .ok()
        .and_then(|whole| gst::glib::filename_to_uri(whole, None).ok())
    else {
        return nothing;
    };
    let sink = AppSink::builder()
        .caps(&gst::Caps::builder("video/x-raw").build())
        .max_buffers(1)
        .build();
    let Ok(fake) = gst::ElementFactory::make("fakesink").build() else {
        return nothing;
    };
    let Ok(pipeline) = gst::ElementFactory::make("playbin")
        .property("uri", uri.as_str())
        .property("video-sink", &sink)
        .property("audio-sink", &fake)
        .build()
    else {
        return nothing;
    };
    // Only the picture: the sound is neither decoded nor missed.
    pipeline.set_property_from_str("flags", "video");
    let found =
        look(&pipeline, &sink, out, most).unwrap_or_else(|needs| Still { needs, ..nothing });
    let _ = pipeline.set_state(gst::State::Null);
    found
}

fn look(
    pipeline: &gst::Element,
    sink: &AppSink,
    out: Option<&Path>,
    most: u32,
) -> Result<Still, Option<String>> {
    let bus = pipeline.bus().ok_or(None)?;
    pipeline.set_state(gst::State::Paused).map_err(|_| None)?;
    settled(&bus)?;
    let length = pipeline.query_duration::<gst::ClockTime>();
    if let Some(length) = length.filter(|length| *length >= LEAST) {
        let into = gst::ClockTime::from_nseconds((length.nseconds() as f64 * INTO) as u64);
        if pipeline
            .seek_simple(gst::SeekFlags::FLUSH | gst::SeekFlags::KEY_UNIT, into)
            .is_ok()
        {
            settled(&bus)?;
        }
    }
    let sample = sink
        .try_pull_preroll(gst::ClockTime::from_seconds(1))
        .ok_or(None)?;
    let info = sample
        .caps()
        .and_then(|caps| VideoInfo::from_caps(caps).ok())
        .ok_or(None)?;
    let par = info.par();
    let par = (
        u32::try_from(par.numer()).unwrap_or(1),
        u32::try_from(par.denom()).unwrap_or(1),
    );
    let (width, height) = Picture {
        width: info.width(),
        height: info.height(),
        par,
    }
    .shown();
    let written = out.is_some_and(|out| write(&sample, (width, height), most, out));
    Ok(Still {
        playable: true,
        needs: None,
        length: length.map(|length| length.nseconds() as f64 / 1e9),
        width: Some(width),
        height: Some(height),
        written,
    })
}

/// The frame as a JPEG at `out`, whole or not at all.
fn write(sample: &gst::Sample, picture: (u32, u32), most: u32, out: &Path) -> bool {
    let Some((width, height)) = within(picture, most) else {
        return false;
    };
    let caps = gst::Caps::builder("image/jpeg")
        .field("width", width as i32)
        .field("height", height as i32)
        .field("pixel-aspect-ratio", gst::Fraction::new(1, 1))
        .build();
    let Ok(jpeg) = gstreamer_video::convert_sample(sample, &caps, Some(PATIENCE)) else {
        return false;
    };
    let Some(bytes) = jpeg.buffer().and_then(|buffer| buffer.map_readable().ok()) else {
        return false;
    };
    let partial = out.with_extension("partial");
    let done = std::fs::write(&partial, bytes.as_slice())
        .and_then(|()| std::fs::rename(&partial, out))
        .is_ok();
    if !done {
        let _ = std::fs::remove_file(&partial);
    }
    done
}
