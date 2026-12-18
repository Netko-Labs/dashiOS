//! A film's subtitles, drawn or not. playbin draws a film's words into its picture (its `text` flag) with an
//! overlay it makes itself; taking the flag away and giving it back while a film is open leaves the words unlinked
//! for good, so the flag stays and the overlay is told to keep quiet instead.

use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};

use gstreamer::{self as gst, prelude::*};

/// How the words are set, by Pango's names: read from a sofa, where playbin's own size is too small.
const FACE: &str = "Sans Semi-Bold 16";

fn is_overlay(element: &gst::Element) -> bool {
    element
        .factory()
        .is_some_and(|factory| factory.name() == "subtitleoverlay")
}

/// Whether the film's words are drawn. They start off.
pub(super) struct Words {
    /// The track asked for, while its words are drawn. What playbin says is in use lags behind what it was told.
    drawn: Option<u32>,
    /// Set by whichever of GStreamer's threads adds the overlay; the deciding thread tells it to keep quiet, since
    /// a property set from inside that signal waits on the thread that sent it.
    came: Arc<AtomicBool>,
}

impl Words {
    /// Watches `playbin` for the overlay it makes, which may come at any time.
    pub(super) fn of(playbin: &gst::Element) -> Self {
        let came = Arc::new(AtomicBool::new(false));
        playbin.set_property("subtitle-font-desc", FACE);
        if let Some(bin) = playbin.downcast_ref::<gst::Bin>() {
            let came = Arc::clone(&came);
            bin.connect_deep_element_added(move |_, _, element| {
                if is_overlay(element) {
                    came.store(true, Ordering::Relaxed);
                }
            });
        }
        Self { drawn: None, came }
    }

    pub(super) fn drawn(&self) -> Option<u32> {
        self.drawn
    }

    /// An overlay that came since the last look is told how things stand.
    pub(super) fn look(&self, playbin: &gst::Element) {
        if self.came.swap(false, Ordering::Relaxed) {
            self.tell(playbin);
        }
    }

    pub(super) fn draw(&mut self, playbin: &gst::Element, drawn: Option<u32>) {
        self.drawn = drawn;
        self.tell(playbin);
    }

    fn tell(&self, playbin: &gst::Element) {
        let Some(bin) = playbin.downcast_ref::<gst::Bin>() else {
            return;
        };
        for element in bin.iterate_recurse().into_iter().flatten() {
            if is_overlay(&element) {
                element.set_property("silent", self.drawn.is_none());
            }
        }
    }
}
