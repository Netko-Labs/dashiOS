//! `dashi-play measure`: how fast this computer decodes a film, fits it to a box and writes the frames where the
//! embed's host would read them, with nothing shown and no sound. Frames come as fast as they are made, so the
//! figure is the room there is: 24 frames a second need a good deal more than 24 here.

use std::{
    path::Path,
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
        mpsc,
    },
    time::{Duration, Instant},
};

use gstreamer::{self as gst, prelude::*};
use serde_json::json;

use crate::{
    fit::{Fitted, fit},
    sink::{caps, video_sink},
    slot::Slot,
};

/// Linux counts a process's time in hundredths of a second (USER_HZ).
const TICKS: f64 = 100.0;

/// The processor time this process has used, in seconds, from /proc/self/stat's `utime` and `stime`.
fn processor() -> f64 {
    let stat = std::fs::read_to_string("/proc/self/stat").unwrap_or_default();
    // The fields after the name, which may hold spaces, start past its closing bracket.
    let fields: Vec<&str> = stat
        .rsplit_once(')')
        .map_or(Vec::new(), |(_, rest)| rest.split_whitespace().collect());
    let ticks = |at: usize| {
        fields
            .get(at)
            .and_then(|field| field.parse::<f64>().ok())
            .unwrap_or(0.0)
    };
    (ticks(11) + ticks(12)) / TICKS
}

pub(crate) fn measure(path: &Path, size: (u32, u32), seconds: u64) -> Result<String, String> {
    let said = |error: gst::glib::BoolError| error.to_string();
    let uri = gst::glib::filename_to_uri(path, None).map_err(|error| error.to_string())?;
    let target: Arc<Mutex<Option<Fitted>>> = Arc::default();
    let frames = Arc::new(AtomicU64::new(0));
    let (first, picture) = mpsc::channel();
    let (sink, filter) = {
        let (target, frames) = (Arc::clone(&target), Arc::clone(&frames));
        let mut slot: Option<Slot> = None;
        video_sink(false, move |frame| {
            let Some(at) = *target
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner())
            else {
                let _ = first.send((frame.width, frame.height));
                return;
            };
            if (frame.width, frame.height) != (at.width, at.height) {
                return;
            }
            if slot.is_none() {
                slot = Slot::new(1, size.0, size.1).ok();
            }
            if slot
                .as_mut()
                .is_some_and(|slot| slot.write(&frame.pixels, at).is_ok())
            {
                frames.fetch_add(1, Ordering::Relaxed);
            }
        })?
    };
    let fake = gst::ElementFactory::make("fakesink")
        .build()
        .map_err(said)?;
    let pipeline = gst::ElementFactory::make("playbin")
        .property("uri", uri.as_str())
        .property("video-sink", &sink)
        .property("audio-sink", &fake)
        .build()
        .map_err(said)?;
    pipeline.set_property_from_str("flags", "video");
    let bus = pipeline.bus().ok_or("no bus")?;
    pipeline
        .set_state(gst::State::Paused)
        .map_err(|_| "the film does not open")?;
    let shown = picture
        .recv_timeout(Duration::from_secs(15))
        .map_err(|_| "the film shows no picture")?;
    let fitted = fit(shown, size.0, size.1).ok_or("nothing to fit")?;
    *target
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(fitted);
    filter.set_property("caps", caps(Some((fitted.width, fitted.height))));
    let _ = bus.timed_pop_filtered(
        gst::ClockTime::from_seconds(15),
        &[gst::MessageType::AsyncDone, gst::MessageType::Error],
    );
    pipeline
        .seek_simple(
            gst::SeekFlags::FLUSH | gst::SeekFlags::KEY_UNIT,
            gst::ClockTime::ZERO,
        )
        .map_err(said)?;
    let _ = bus.timed_pop_filtered(
        gst::ClockTime::from_seconds(15),
        &[gst::MessageType::AsyncDone, gst::MessageType::Error],
    );
    let (began, used, counted) = (Instant::now(), processor(), frames.load(Ordering::Relaxed));
    pipeline
        .set_state(gst::State::Playing)
        .map_err(|_| "the film does not play")?;
    let ended = bus.timed_pop_filtered(
        gst::ClockTime::from_seconds(seconds),
        &[gst::MessageType::Eos, gst::MessageType::Error],
    );
    let (wall, cpu, made) = (
        began.elapsed().as_secs_f64(),
        processor() - used,
        frames.load(Ordering::Relaxed) - counted,
    );
    let _ = pipeline.set_state(gst::State::Null);
    if let Some(gst::MessageView::Error(error)) = ended.as_ref().map(|message| message.view()) {
        return Err(error.error().to_string());
    }
    let round = |value: f64| (value * 100.0).round() / 100.0;
    Ok(json!({
        "picture": [shown.0, shown.1],
        "box": [size.0, size.1],
        "fitted": [fitted.width, fitted.height],
        "frames": made,
        "seconds": round(wall),
        "framesASecond": round(made as f64 / wall.max(0.001)),
        "cores": round(cpu / wall.max(0.001)),
    })
    .to_string())
}
