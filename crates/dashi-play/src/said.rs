//! What GStreamer's messages mean to a film, and its tracks as the app is told them. A file is never trusted: what
//! GStreamer refuses becomes an error in words for the person, never a panic.

use gstreamer::{self as gst, prelude::*};

use crate::protocol::{ErrorKind, Event, Track};

/// One of GStreamer's messages, as the player acts on it.
pub(crate) enum Said {
    /// A seek or a change of state is done: the film stands at a frame.
    Settled,
    /// The film reached its end.
    Ended,
    /// Something to tell the app; the film goes on.
    Told(Event),
    /// The film is over: why, in words.
    Over(Event),
    Nothing,
}

fn error(kind: ErrorKind, words: String) -> Event {
    Event::Error { kind, words }
}

/// What a missing-plugin message asks for, as a person names it: "H.265 decoder", without the profile GStreamer
/// adds in brackets.
pub(crate) fn decoder(missing: &gst::StructureRef) -> String {
    let name = missing.get::<String>("name").unwrap_or_default();
    let plain = plain(&name);
    if plain.is_empty() {
        "decoder for it".into()
    } else {
        plain
    }
}

/// `name` without what stands in brackets, its spaces single.
fn plain(name: &str) -> String {
    let mut depth = 0_u32;
    let kept: String = name
        .chars()
        .filter(|letter| {
            match letter {
                '(' => depth += 1,
                ')' => depth = depth.saturating_sub(1),
                _ => return depth == 0,
            }
            false
        })
        .collect();
    kept.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// A decoder this computer lacks: without the picture's there is no film, without the sound's it is silent.
fn missing(missing: &gst::StructureRef) -> Said {
    let name = decoder(missing);
    let picture = missing.get::<gst::Caps>("detail").ok().and_then(|caps| {
        caps.structure(0)
            .map(|first| first.name().starts_with("video/"))
    });
    if picture == Some(false) {
        let words = format!("This computer has no {name}: the film plays without sound.");
        Said::Told(error(ErrorKind::Sound, words))
    } else {
        let words = format!("This film can't be played: this computer has no {name}.");
        Said::Over(error(ErrorKind::Unsupported, words))
    }
}

fn failed(cause: &gst::glib::Error) -> Event {
    let gone = cause.matches(gst::ResourceError::NotFound)
        || cause.matches(gst::ResourceError::OpenRead)
        || cause.matches(gst::ResourceError::Read);
    let no_film = cause.matches(gst::StreamError::TypeNotFound)
        || cause.matches(gst::StreamError::WrongType)
        || cause.matches(gst::StreamError::Demux);
    let lacking = cause.matches(gst::CoreError::MissingPlugin)
        || cause.matches(gst::StreamError::CodecNotFound);
    match (gone, no_film, lacking) {
        (true, ..) => error(ErrorKind::Unreadable, "That film can't be read.".into()),
        (_, true, _) => error(
            ErrorKind::Unreadable,
            "That file is not a film this computer can play.".into(),
        ),
        (.., true) => error(
            ErrorKind::Unsupported,
            "This film is in a format this computer can't play yet.".into(),
        ),
        _ => error(
            ErrorKind::Failed,
            format!("The film stopped: {}", cause.message()),
        ),
    }
}

pub(crate) fn said(message: &gst::Message) -> Said {
    match message.view() {
        gst::MessageView::AsyncDone(_) => Said::Settled,
        gst::MessageView::Eos(_) => Said::Ended,
        gst::MessageView::Element(element) => element
            .structure()
            .filter(|said| said.name() == "missing-plugin")
            .map_or(Said::Nothing, missing),
        gst::MessageView::Error(wrong) => Said::Over(failed(&wrong.error())),
        _ => Said::Nothing,
    }
}

fn list(playbin: &gst::Element, count: &str, tags: &str) -> Vec<Track> {
    let count = playbin.property::<i32>(count).max(0);
    (0..count)
        .map(|id| {
            let tags = playbin.emit_by_name::<Option<gst::TagList>>(tags, &[&id]);
            let name = tags
                .as_ref()
                .and_then(|tags| tags.get::<gst::tags::Title>())
                .map(|title| title.get().to_string())
                .unwrap_or_default();
            let language = tags
                .as_ref()
                .and_then(|tags| tags.get::<gst::tags::LanguageCode>())
                .map(|code| code.get().to_string());
            Track {
                id: id as u32,
                name,
                language,
            }
        })
        .collect()
}

/// The film's tracks and the ones in use; `words`: the subtitle track drawn, if any.
pub(crate) fn tracks(playbin: &gst::Element, words: Option<u32>) -> Event {
    let current = |name: &str| u32::try_from(playbin.property::<i32>(name)).ok();
    let audio = list(playbin, "n-audio", "get-audio-tags");
    let texts = list(playbin, "n-text", "get-text-tags");
    Event::Tracks {
        audio_at: current("current-audio").filter(|at| (*at as usize) < audio.len()),
        subtitles_at: words.filter(|at| (*at as usize) < texts.len()),
        audio,
        subtitles: texts,
    }
}

#[cfg(test)]
mod tests {
    use super::plain;

    #[test]
    fn a_decoder_is_named_without_its_profile() {
        assert_eq!(plain("H.265 (Main Profile) decoder"), "H.265 decoder");
        assert_eq!(plain("AV1 decoder"), "AV1 decoder");
        assert_eq!(plain("MPEG-4 AAC (LC (low)) decoder"), "MPEG-4 AAC decoder");
        assert_eq!(plain("(only brackets)"), "");
    }
}
