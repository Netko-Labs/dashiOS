//! What the app asks of a film that is open: play and pause, a place to go to, a track; and where the film is.

use gstreamer::{self as gst, prelude::*};

use super::{Player, clock, seconds};
use crate::{
    protocol::{Event, Request},
    said::tracks,
};

impl Player {
    pub(crate) fn asked(&mut self, request: &Request) -> Vec<Event> {
        match *request {
            Request::Play | Request::Pause => {
                self.playing = matches!(request, Request::Play);
                if !self.ready {
                    return Vec::new();
                }
                // A film at its end that is asked to play starts over.
                if self.playing && self.ended {
                    self.ended = false;
                    self.seek(0.0);
                }
                let _ = self.pipeline.set_state(if self.playing {
                    gst::State::Playing
                } else {
                    gst::State::Paused
                });
                vec![Event::State {
                    state: self.state(),
                }]
            }
            Request::Seek { to } => {
                if !self.ready {
                    self.start = to;
                    self.at = to;
                    return Vec::new();
                }
                let was = self.ended;
                self.ended = false;
                self.seek(to);
                let mut events = vec![self.place()];
                if was {
                    events.push(Event::State {
                        state: self.state(),
                    });
                }
                events
            }
            Request::Audio { track } => {
                if i32::try_from(track)
                    .is_ok_and(|track| track < self.pipeline.property::<i32>("n-audio"))
                {
                    // Heard once what was already read of the track before has played: a second or so.
                    self.pipeline.set_property("current-audio", track as i32);
                }
                vec![tracks(&self.pipeline, self.words.drawn())]
            }
            Request::Subtitles { track } => {
                let known = track.filter(|track| {
                    i32::try_from(*track)
                        .is_ok_and(|track| track < self.pipeline.property::<i32>("n-text"))
                });
                // Another track's words come with its next line: reading the film again from here to have them
                // at once stops it for good (a flushing seek on the heels of playbin's switch never returns).
                if let Some(track) = known {
                    self.pipeline.set_property("current-text", track as i32);
                }
                self.words.draw(&self.pipeline, known);
                vec![tracks(&self.pipeline, self.words.drawn())]
            }
            Request::Open { .. } | Request::Stop => Vec::new(),
        }
    }

    /// To `to`, at a picture that can be shown at once: the one after it going forward, the one before going back,
    /// so a step always moves.
    fn seek(&mut self, to: f64) {
        let length = self
            .pipeline
            .query_duration::<gst::ClockTime>()
            .map(seconds);
        let to = length.map_or(to, |length| to.min(length));
        let snap = if to > self.position() {
            gst::SeekFlags::SNAP_AFTER
        } else {
            gst::SeekFlags::SNAP_BEFORE
        };
        if self
            .pipeline
            .seek_simple(
                gst::SeekFlags::FLUSH | gst::SeekFlags::KEY_UNIT | snap,
                clock(to),
            )
            .is_ok()
        {
            self.idle = false;
            self.at = to;
        }
    }

    pub(super) fn position(&mut self) -> f64 {
        if let Some(position) = self.pipeline.query_position::<gst::ClockTime>() {
            self.at = seconds(position);
        }
        self.at
    }

    /// Where the film is, to say about twice a second.
    pub(crate) fn place(&mut self) -> Event {
        let length = self
            .pipeline
            .query_duration::<gst::ClockTime>()
            .map(seconds);
        let at = if self.ready && self.idle {
            self.position()
        } else {
            self.at
        };
        Event::Position {
            at,
            length,
            dropped: self.link.dropped(),
        }
    }

    pub(crate) fn ticking(&self) -> bool {
        self.ready && !self.ended
    }
}
