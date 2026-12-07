//! What a screen shows: its last frame's elements, each as the damage tracker
//! sees it (its id, commit, place, source, opacity and turn, in order), the
//! planes the frame could use, and the screen's mode, turn and scale. A look
//! whose picture is the same has nothing new to show, and draws nothing.
//!
//! smithay would still draw it: it repaints the buffer it draws into next
//! from that buffer's age (every change since that buffer last showed), and a
//! buffer older than the one on screen always has some after a change. So each
//! change cost a second frame, a copy of the first, drawn and flipped: a tag
//! that breathes four times a second took eight frames (decisions.md D1341).
//! The older buffer is repainted when something changes again; its age still
//! counts every change since it last showed.

use smithay::{
    backend::{
        drm::compositor::FrameFlags,
        renderer::{
            element::{Element, Id, Kind},
            utils::CommitCounter,
        },
    },
    output::{Mode, Output},
    utils::{Buffer, Physical, Rectangle, Transform},
};

/// One element as the damage tracker compares it from frame to frame.
#[derive(Debug, Clone, PartialEq)]
struct Mark {
    id: Id,
    commit: CommitCounter,
    geometry: Rectangle<i32, Physical>,
    src: Rectangle<f64, Buffer>,
    alpha: f32,
    transform: Transform,
    kind: Kind,
}

/// A frame's elements, its planes, and the screen it is for.
#[derive(Debug, Clone, PartialEq)]
pub(super) struct Picture {
    flags: FrameFlags,
    mode: Option<Mode>,
    turned: Transform,
    scale: f64,
    marks: Vec<Mark>,
}

impl Picture {
    /// The picture `elements` make on `output`, drawn with `flags`.
    pub(super) fn of<E: Element>(output: &Output, elements: &[E], flags: FrameFlags) -> Picture {
        let scale = output.current_scale().fractional_scale();
        let marks = elements
            .iter()
            .map(|element| Mark {
                id: element.id().clone(),
                commit: element.current_commit(),
                geometry: element.geometry(scale.into()),
                src: element.src(),
                alpha: element.alpha(),
                transform: element.transform(),
                kind: element.kind(),
            })
            .collect();
        Picture {
            flags,
            mode: output.current_mode(),
            turned: output.current_transform(),
            scale,
            marks,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use smithay::backend::renderer::element::solid::SolidColorRenderElement;
    use smithay::output::{PhysicalProperties, Scale, Subpixel};

    fn screen() -> Output {
        let output = Output::new(
            "test".into(),
            PhysicalProperties {
                size: (0, 0).into(),
                subpixel: Subpixel::Unknown,
                make: String::new(),
                model: String::new(),
            },
        );
        let mode = Mode {
            size: (1920, 1200).into(),
            refresh: 60_000,
        };
        output.change_current_state(Some(mode), None, Some(Scale::Integer(1)), None);
        output
    }

    fn tag(id: &Id, commit: CommitCounter, x: i32, alpha: f32) -> SolidColorRenderElement {
        let geometry = Rectangle::new((x, 0).into(), (16, 16).into());
        SolidColorRenderElement::new(
            id.clone(),
            geometry,
            commit,
            [1.0, 1.0, 1.0, alpha],
            Kind::Unspecified,
        )
    }

    #[test]
    fn the_same_elements_make_the_same_picture_and_any_change_another() {
        let output = screen();
        let (bar, tag_id) = (Id::new(), Id::new());
        let mut commit = CommitCounter::default();
        let flags = FrameFlags::DEFAULT;
        let picture = |elements: &[SolidColorRenderElement]| Picture::of(&output, elements, flags);
        let shown = picture(&[tag(&tag_id, commit, 10, 1.0), tag(&bar, commit, 0, 1.0)]);
        // Built again from the same elements: nothing new to show.
        assert_eq!(
            shown,
            picture(&[tag(&tag_id, commit, 10, 1.0), tag(&bar, commit, 0, 1.0)])
        );
        // A new commit (a client drew), a move, an opacity, the order: each is a change.
        let before = commit;
        commit.increment();
        assert_ne!(
            shown,
            picture(&[tag(&tag_id, commit, 10, 1.0), tag(&bar, before, 0, 1.0)])
        );
        assert_ne!(
            shown,
            picture(&[tag(&tag_id, before, 12, 1.0), tag(&bar, before, 0, 1.0)])
        );
        assert_ne!(
            shown,
            picture(&[tag(&tag_id, before, 10, 0.5), tag(&bar, before, 0, 1.0)])
        );
        assert_ne!(
            shown,
            picture(&[tag(&bar, before, 0, 1.0), tag(&tag_id, before, 10, 1.0)])
        );
        // Fewer planes allowed (after a refusal, planes.rs) is a change too.
        let elements = [tag(&tag_id, before, 10, 1.0), tag(&bar, before, 0, 1.0)];
        assert_ne!(shown, Picture::of(&output, &elements, FrameFlags::empty()));
    }

    #[test]
    fn a_reset_screen_or_a_frame_given_up_on_is_drawn_again() {
        use super::super::flip::{Flip, Watch};
        use std::time::Duration;
        let ms = Duration::from_millis;
        let output = screen();
        let elements = [tag(&Id::new(), CommitCounter::default(), 0, 1.0)];
        let picture = Picture::of(&output, &elements, FrameFlags::DEFAULT);
        let mut flip = Flip::default();
        assert!(!flip.shows(&picture), "a new screen draws");
        flip.queue(ms(100));
        flip.showing(picture.clone());
        assert_eq!(flip.vblank(ms(116)), super::super::flip::Vblank::Shown);
        assert!(flip.shows(&picture), "shown: nothing new to draw");
        // Powered, a new mode, the session back: drawn again.
        flip.clear();
        assert!(!flip.shows(&picture));
        // A frame whose vblank never came may not be on screen: drawn again.
        flip.queue(ms(200));
        flip.showing(picture.clone());
        assert_eq!(flip.check(ms(1200)), Watch::Overdue { first: true });
        assert!(!flip.shows(&picture));
    }
}
