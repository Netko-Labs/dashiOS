//! What the app and dashi-play say to each other (docs/play.md): one JSON object a line, the app's requests on
//! dashi-play's standard input and its events on its standard output. The shell's shapes
//! (`apps/library/lib/play/shapes.ts`) are the same messages; `fixtures.rs` writes one of each for them to parse.

use serde::{Deserialize, Serialize};

/// The version `ready` names. A new field or message a reader may skip keeps it; anything else raises it.
pub(crate) const VERSION: u32 = 1;

/// What the app asks.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(
    tag = "type",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
pub(crate) enum Request {
    /// The film at `path`, from `at` seconds, playing unless `paused`. The film before it, if any, ends.
    Open {
        path: String,
        #[serde(default)]
        at: f64,
        #[serde(default)]
        paused: bool,
    },
    Play,
    Pause,
    /// To `to` seconds from the start, at the picture nearest it that can be shown at once.
    Seek {
        to: f64,
    },
    /// The sound of the audio track `track`, one of `tracks`' ids.
    Audio {
        track: u32,
    },
    /// The subtitle track `track`; none with null.
    Subtitles {
        track: Option<u32>,
    },
    /// The film ends and dashi-play exits.
    Stop,
}

/// What dashi-play says.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(
    tag = "type",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
pub(crate) enum Event {
    /// First: it listens on the embed's socket and reads requests.
    Ready {
        version: u32,
    },
    State {
        state: PlayState,
    },
    /// About twice a second while a film is open: seconds from the start, the film's length when it is known, and
    /// the frames left out so far because the window had not shown the ones before.
    Position {
        at: f64,
        length: Option<f64>,
        dropped: u64,
    },
    /// The film's tracks, once it is open and when the one in use changes.
    Tracks {
        audio: Vec<Track>,
        subtitles: Vec<Track>,
        audio_at: Option<u32>,
        subtitles_at: Option<u32>,
    },
    /// Something went wrong, in words for the person. The film is over unless `kind` is `sound`.
    Error {
        kind: ErrorKind,
        words: String,
    },
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub(crate) enum PlayState {
    /// Opening, or finding its place after a seek.
    Loading,
    Playing,
    Paused,
    /// The film reached its end.
    Ended,
    /// No film is open.
    Stopped,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub(crate) enum ErrorKind {
    /// The file is not there, can't be read, or is no film.
    Unreadable,
    /// Its picture is in a format this computer has no decoder for.
    Unsupported,
    /// Its sound can't be played; the picture goes on.
    Sound,
    /// Anything else that ends the film.
    Failed,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub(crate) struct Track {
    pub id: u32,
    /// The track's own title, or its language in words; empty when it says neither.
    pub name: String,
    /// The language's code as the file gives it ("en", "spa").
    pub language: Option<String>,
}

/// What `dashi-play still` prints: one line about the film it was given.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Still {
    /// Whether its picture can be decoded here.
    pub playable: bool,
    /// What it would take, when not: the decoder's name ("H.265 decoder"), or why it is no film.
    pub needs: Option<String>,
    /// Seconds; null when the file does not say.
    pub length: Option<f64>,
    /// The picture's size as it is shown, in pixels; null when there is none.
    pub width: Option<u32>,
    pub height: Option<u32>,
    /// Whether the frame was written.
    pub written: bool,
}

/// One request from a line. A line that is no request is an error in words, never a panic.
pub(crate) fn parse_request(line: &str) -> Result<Request, String> {
    let request: Request =
        serde_json::from_str(line).map_err(|error| format!("not a request: {error}"))?;
    match &request {
        Request::Open { at, .. } | Request::Seek { to: at } if !at.is_finite() || *at < 0.0 => {
            Err("a time is seconds from the start, zero or more".into())
        }
        _ => Ok(request),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_request_reads_from_its_line() {
        assert_eq!(
            parse_request(r#"{"type":"open","path":"/films/a.mp4"}"#),
            Ok(Request::Open {
                path: "/films/a.mp4".into(),
                at: 0.0,
                paused: false
            })
        );
        assert_eq!(
            parse_request(r#"{"type":"seek","to":12.5}"#),
            Ok(Request::Seek { to: 12.5 })
        );
        assert_eq!(
            parse_request(r#"{"type":"subtitles","track":null}"#),
            Ok(Request::Subtitles { track: None })
        );
    }

    #[test]
    fn a_line_that_is_no_request_is_refused_in_words() {
        for line in [
            "",
            "{",
            r#"{"type":"fly"}"#,
            r#"{"type":"seek"}"#,
            r#"{"type":"seek","to":-1}"#,
            r#"{"type":"open","path":7}"#,
        ] {
            assert!(parse_request(line).is_err(), "{line}");
        }
        assert!(parse_request(r#"{"type":"seek","to":1e999}"#).is_err());
    }

    #[test]
    fn an_event_is_one_line() {
        let line = serde_json::to_string(&Event::Position {
            at: 1.5,
            length: None,
            dropped: 2,
        })
        .unwrap();
        assert_eq!(
            line,
            r#"{"type":"position","at":1.5,"length":null,"dropped":2}"#
        );
        let tracks = Event::Tracks {
            audio: vec![],
            subtitles: vec![],
            audio_at: None,
            subtitles_at: Some(1),
        };
        assert!(
            serde_json::to_string(&tracks)
                .unwrap()
                .contains(r#""subtitlesAt":1"#)
        );
    }
}
