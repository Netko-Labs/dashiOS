//! One film playing: GStreamer's playbin with dashi-play's picture sink (sink.rs) and the person's sound output.
//! It opens paused, learns the picture's size from its first frame and the box's from the embed's host, shows the
//! picture fitted (fit.rs), and only then is ready: it goes to where it was asked to start and plays. What the file
//! holds is never trusted: anything GStreamer refuses is an error event in words.

use std::{
    path::Path,
    sync::{Arc, Mutex, mpsc::Sender},
};

use gstreamer::{self as gst, prelude::*};

mod asked;
mod words;

use crate::{
    fit::{Fitted, fit},
    link::Link,
    protocol::{ErrorKind, Event, PlayState, Request},
    said::{Said, said, tracks},
    sink::{caps, video_sink},
};

/// What the threads tell the one that decides.
pub(crate) enum Note {
    Request(Request),
    /// A line that was no request.
    Refused(String),
    /// The app's end of the pipe closed: the app is gone.
    Closed,
    /// Film `film`'s picture is this large, in square pixels.
    Picture {
        film: u64,
        width: u32,
        height: u32,
    },
    /// The embed's box has a size, or a new one.
    Box,
}

/// playbin's flags: the picture, the sound, and the words (`words.rs` says whether they show).
const FLAGS: &str = "video+audio+text+soft-volume+deinterlace";

pub(crate) struct Player {
    pipeline: gst::Element,
    filter: gst::Element,
    link: Arc<Link>,
    /// The size the frames are made at; none until the picture and the box are both known.
    target: Arc<Mutex<Option<(u32, u32)>>>,
    picture: Option<(u32, u32)>,
    /// What the app wants: playing, or paused.
    playing: bool,
    /// Seconds from the start to begin at, until it is ready.
    start: f64,
    /// The first frame has been shown at its fitted size.
    ready: bool,
    /// No seek or change of state is under way.
    idle: bool,
    /// The frame on screen was made for another size.
    redraw: bool,
    ended: bool,
    /// Where it last was, for when GStreamer can't say.
    at: f64,
    words: words::Words,
}

fn seconds(time: gst::ClockTime) -> f64 {
    time.nseconds() as f64 / 1e9
}

fn clock(seconds: f64) -> gst::ClockTime {
    gst::ClockTime::from_nseconds((seconds.max(0.0) * 1e9) as u64)
}

impl Player {
    pub(crate) fn open(
        path: &str,
        at: f64,
        paused: bool,
        film: u64,
        link: &Arc<Link>,
        notes: &Sender<Note>,
    ) -> Result<Self, (ErrorKind, String)> {
        let unreadable = |why: String| (ErrorKind::Unreadable, why);
        let failed = |why: String| (ErrorKind::Failed, why);
        let file = Path::new(path);
        if !file.is_absolute() || !file.is_file() {
            return Err(unreadable("That film is no longer there.".into()));
        }
        let uri = gst::glib::filename_to_uri(file, None)
            .map_err(|error| unreadable(error.to_string()))?;
        let target = Arc::new(Mutex::new(None));
        let (sink, filter) = {
            let (link, target, notes) = (Arc::clone(link), Arc::clone(&target), notes.clone());
            video_sink(true, move |frame| {
                let wanted = *target
                    .lock()
                    .unwrap_or_else(|poisoned| poisoned.into_inner());
                let size = (frame.width, frame.height);
                if wanted.is_none() {
                    let _ = notes.send(Note::Picture {
                        film,
                        width: frame.width,
                        height: frame.height,
                    });
                } else if wanted == Some(size)
                    && let Some((width, height)) = link.size()
                    && frame.width <= width
                    && frame.height <= height
                {
                    let at = Fitted {
                        x: (width - frame.width) / 2,
                        y: (height - frame.height) / 2,
                        width: frame.width,
                        height: frame.height,
                    };
                    link.show(&frame.pixels, at);
                }
            })
            .map_err(failed)?
        };
        let pipeline = gst::ElementFactory::make("playbin")
            .property("uri", uri.as_str())
            .property("video-sink", &sink)
            .build()
            .map_err(|error| failed(format!("GStreamer's playbin is missing: {error}")))?;
        pipeline.set_property_from_str("flags", FLAGS);
        let words = words::Words::of(&pipeline);
        // Subtitles in a file of the film's name beside it are a track like the film's own.
        let beside = file.with_extension("srt");
        if beside.is_file()
            && let Ok(uri) = gst::glib::filename_to_uri(&beside, None)
        {
            pipeline.set_property("suburi", uri.as_str());
        }
        pipeline
            .set_state(gst::State::Paused)
            .map_err(|_| failed("The film couldn't be opened.".into()))?;
        Ok(Self {
            pipeline,
            filter,
            link: Arc::clone(link),
            target,
            picture: None,
            playing: !paused,
            start: at,
            ready: false,
            idle: false,
            redraw: false,
            ended: false,
            at,
            words,
        })
    }

    fn state(&self) -> PlayState {
        match (self.ready, self.ended, self.playing) {
            (false, ..) => PlayState::Loading,
            (_, true, _) => PlayState::Ended,
            (.., true) => PlayState::Playing,
            _ => PlayState::Paused,
        }
    }

    /// The picture's size, from its first frame.
    pub(crate) fn picture(&mut self, width: u32, height: u32) -> Vec<Event> {
        self.picture = Some((width, height));
        self.refit()
    }

    /// The picture fitted in the box as both are now: the frames are made that large from here on.
    pub(crate) fn refit(&mut self) -> Vec<Event> {
        let (Some(picture), Some((width, height))) = (self.picture, self.link.size()) else {
            return Vec::new();
        };
        let Some(fitted) = fit(picture, width, height) else {
            return Vec::new();
        };
        let size = Some((fitted.width, fitted.height));
        {
            let mut target = self
                .target
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            if *target == size {
                return Vec::new();
            }
            *target = size;
        }
        self.filter.set_property("caps", caps(size));
        self.redraw = true;
        self.advance()
    }

    /// The next step toward a film that is ready and shows the right frame, when nothing is under way.
    fn advance(&mut self) -> Vec<Event> {
        if !self.idle {
            return Vec::new();
        }
        // A film that plays makes its next frame at the new size by itself; one that stands is asked for its frame again.
        if self.redraw && !(self.ready && self.playing && !self.ended) {
            self.redraw = false;
            let to = if self.ready {
                self.position()
            } else {
                self.start
            };
            self.idle = self
                .pipeline
                .seek_simple(gst::SeekFlags::FLUSH | gst::SeekFlags::ACCURATE, clock(to))
                .is_err();
            if !self.idle {
                return Vec::new();
            }
        }
        self.redraw = false;
        let pictured = self
            .target
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .is_some();
        if self.ready || !(pictured || self.pipeline.property::<i32>("n-video") == 0) {
            return Vec::new();
        }
        self.ready = true;
        if self.playing {
            let _ = self.pipeline.set_state(gst::State::Playing);
        }
        vec![
            tracks(&self.pipeline, self.words.drawn()),
            Event::State {
                state: self.state(),
            },
            self.place(),
        ]
    }

    /// What GStreamer said. `Err` ends the film: the event to say, in words.
    pub(crate) fn heard(&mut self, message: &gst::Message) -> Result<Vec<Event>, Event> {
        match said(message) {
            Said::Settled => {
                self.idle = true;
                Ok(self.advance())
            }
            Said::Ended => {
                self.ended = true;
                Ok(vec![
                    self.place(),
                    Event::State {
                        state: PlayState::Ended,
                    },
                ])
            }
            Said::Told(event) => Ok(vec![event]),
            Said::Over(event) => Err(event),
            Said::Nothing => Ok(Vec::new()),
        }
    }

    /// GStreamer's messages, to be looked at each turn; an overlay for words that came since is set as asked.
    pub(crate) fn bus(&self) -> Option<gst::Bus> {
        self.words.look(&self.pipeline);
        self.pipeline.bus()
    }
}

impl Drop for Player {
    fn drop(&mut self) {
        let _ = self.pipeline.set_state(gst::State::Null);
    }
}
