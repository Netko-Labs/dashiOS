//! dashi-play's golden fixtures: one of every request, event and still, through the Rust types. The app's shapes
//! parse them (packages/shell/test/play-contract.test.ts); `cargo test` rewrites them until they are committed.

use serde_json::{Value, json};

use crate::protocol::{ErrorKind, Event, PlayState, Request, Still, Track, VERSION};

fn requests() -> Vec<Request> {
    vec![
        Request::Open {
            path: "/home/dashi/Videos/Harbour.mp4".into(),
            at: 0.0,
            paused: false,
        },
        Request::Open {
            path: "/home/dashi/Videos/Harbour.mp4".into(),
            at: 754.5,
            paused: true,
        },
        Request::Play,
        Request::Pause,
        Request::Seek { to: 764.5 },
        Request::Audio { track: 1 },
        Request::Subtitles { track: Some(0) },
        Request::Subtitles { track: None },
        Request::Stop,
    ]
}

fn events() -> Vec<Event> {
    let track = |id, name: &str, language: Option<&str>| Track {
        id,
        name: name.into(),
        language: language.map(Into::into),
    };
    vec![
        Event::Ready { version: VERSION },
        Event::State {
            state: PlayState::Loading,
        },
        Event::State {
            state: PlayState::Playing,
        },
        Event::State {
            state: PlayState::Paused,
        },
        Event::State {
            state: PlayState::Ended,
        },
        Event::State {
            state: PlayState::Stopped,
        },
        Event::Position {
            at: 12.48,
            length: Some(5400.0),
            dropped: 0,
        },
        Event::Position {
            at: 0.0,
            length: None,
            dropped: 3,
        },
        Event::Tracks {
            audio: vec![track(0, "", Some("en")), track(1, "Commentary", Some("en"))],
            subtitles: vec![track(0, "", Some("es"))],
            audio_at: Some(0),
            subtitles_at: None,
        },
        Event::Tracks {
            audio: vec![],
            subtitles: vec![track(0, "", None)],
            audio_at: None,
            subtitles_at: Some(0),
        },
        Event::Error {
            kind: ErrorKind::Unreadable,
            words: "That film can't be read.".into(),
        },
        Event::Error {
            kind: ErrorKind::Unsupported,
            words: "This film can't be played: this computer has no AV1 decoder.".into(),
        },
        Event::Error {
            kind: ErrorKind::Sound,
            words: "This computer has no DTS decoder: the film plays without sound.".into(),
        },
        Event::Error {
            kind: ErrorKind::Failed,
            words: "The film stopped: the stream ended early".into(),
        },
    ]
}

fn stills() -> Vec<Still> {
    vec![
        Still {
            playable: true,
            needs: None,
            length: Some(5400.0),
            width: Some(1920),
            height: Some(804),
            written: true,
        },
        Still {
            playable: false,
            needs: Some("AV1 decoder".into()),
            length: Some(61.5),
            width: None,
            height: None,
            written: false,
        },
        Still {
            playable: false,
            needs: None,
            length: None,
            width: None,
            height: None,
            written: false,
        },
    ]
}

#[test]
fn every_message_reads_back_as_it_was_written() {
    for request in requests() {
        let line = serde_json::to_string(&request).unwrap();
        assert_eq!(crate::protocol::parse_request(&line), Ok(request), "{line}");
    }
    for event in events() {
        let line = serde_json::to_string(&event).unwrap();
        assert_eq!(
            serde_json::from_str::<Event>(&line).unwrap(),
            event,
            "{line}"
        );
    }
}

#[test]
fn the_fixtures_are_current() {
    let value: Value = json!({ "requests": requests(), "events": events(), "stills": stills() });
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../test/fixtures/play/messages.json");
    let text = serde_json::to_string_pretty(&value).unwrap() + "\n";
    if std::fs::read_to_string(&path).ok().as_deref() == Some(text.as_str()) {
        return;
    }
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(&path, text).unwrap();
    panic!("test/fixtures/play/ was out of date and is rewritten: commit it");
}
