//! One pane of glass in a screen's elements: put where its surface is drawn
//! (behind it), then frosted (frost.rs) once everything behind it is known.
//! Until then, or where nothing frosts (nested, a GPU whose shaders did not
//! compile), it is nothing: no size, no damage, and what is behind shows.
//! Drawn, it reaches its hairline's width past the pane (the hairline is
//! outside the edge) and is opaque inside it but for its corners. A pane cut
//! to what clips it on its surface (`cut`: a list scrolled past it) is drawn
//! only there, its shape still the whole pane's, cut straight.

use smithay::{
    backend::renderer::{
        Renderer, Texture,
        element::{Element, Id, Kind, RenderElement, UnderlyingStorage},
        gles::{GlesTexProgram, GlesTexture},
        utils::{CommitCounter, OpaqueRegions},
    },
    utils::{Buffer, Physical, Point, Rectangle, Scale, Size},
};

use super::{
    hug::Bend,
    kawase::ORIENT,
    shape::{opaque, outer},
    style::Look,
};
use crate::render::GlesAccess;

/// Whose pane: one of the shell's surfaces (IPC `glass`, by namespace), or a client's surface.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub(crate) enum Owner {
    Shell(String),
    Surface(smithay::reexports::wayland_server::backend::ObjectId),
    /// Where a dragged window would tile (WI-10): no words on it, so its tone goes nowhere.
    TilePreview,
    /// A window's outline while another is peeked at (AN-5): no words on it either.
    Peek,
}

/// Which pane this is, from frame to frame: its owner and its place in the list.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub(crate) struct PaneKey {
    pub owner: Owner,
    pub index: usize,
}

/// What a pane is cut to besides its own corners: its window's frame, in the screen's pixels,
/// with the frame's radius at the top and at the bottom.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct Clip {
    pub rect: Rectangle<i32, Physical>,
    pub radii: (f32, f32),
}

/// What frosting gave the pane: the blurred picture and the part of it under the pane.
#[derive(Clone)]
pub(super) struct Frosted {
    pub id: Id,
    pub commit: CommitCounter,
    pub texture: GlesTexture,
    pub src: Rectangle<f64, Buffer>,
    pub program: GlesTexProgram,
}

pub(crate) struct GlassElement {
    pub(super) key: PaneKey,
    /// Where it is on the screen, in the screen's pixels: the whole pane, its corners its own.
    pub(super) geometry: Rectangle<i32, Physical>,
    /// What of it shows (none: all of it), in the screen's pixels.
    pub(super) cut: Option<Rectangle<i32, Physical>>,
    /// Its look, with the radius and blur in the screen's pixels.
    pub(super) look: Look,
    pub(super) alpha: f32,
    pub(super) clip: Option<Clip>,
    /// Its level's solid twin, for when it is too deep under other glass (GL-2).
    pub(super) twin: Option<[f32; 3]>,
    pub(super) frosted: Option<Frosted>,
    /// A window's corner it hugs, and where its bottom hairline runs (hug.rs).
    pub(super) bend: Bend,
    /// Shown where no frost is: an id of its own, never damaged.
    idle: Id,
}

impl GlassElement {
    pub(super) fn new(
        key: PaneKey,
        geometry: Rectangle<i32, Physical>,
        look: Look,
        alpha: f32,
    ) -> Self {
        Self {
            key,
            geometry,
            look,
            alpha,
            cut: None,
            clip: None,
            twin: None,
            frosted: None,
            bend: Bend::default(),
            idle: Id::new(),
        }
    }

    pub(crate) fn clipped(self, clip: Option<Clip>, twin: Option<[f32; 3]>) -> Self {
        Self { clip, twin, ..self }
    }

    /// Shown only inside `cut` (the screen's pixels), its shape kept.
    pub(crate) fn cut_to(self, cut: Option<Rectangle<i32, Physical>>) -> Self {
        Self { cut, ..self }
    }

    /// What of the pane shows: all of it, or what its cut keeps.
    pub(super) fn visible(&self) -> Rectangle<i32, Physical> {
        self.cut
            .and_then(|cut| cut.intersection(self.geometry))
            .unwrap_or(self.geometry)
    }

    /// How far it reaches past the pane: its hairline, in whole pixels.
    pub(super) fn keel(&self) -> i32 {
        // A pane hugging a corner draws its hairline inside itself, along the window's arc.
        if self.look.keel.1[3] <= 0.0 || self.bend.hug.is_some() {
            return 0;
        }
        self.look.keel.0.ceil().clamp(0.0, 8.0) as i32
    }

    /// What is drawn: the pane and its hairline, but for what its cut leaves out (the hairline
    /// only along the edges the cut keeps).
    pub(super) fn outer(&self) -> Rectangle<i32, Physical> {
        outer(self.geometry, self.cut, self.keel())
    }

    fn shown(&self) -> Rectangle<i32, Physical> {
        match self.frosted {
            Some(_) => self.outer(),
            None => Rectangle::new(self.geometry.loc, Size::default()),
        }
    }
}

impl Element for GlassElement {
    fn id(&self) -> &Id {
        self.frosted.as_ref().map_or(&self.idle, |f| &f.id)
    }

    fn current_commit(&self) -> CommitCounter {
        self.frosted
            .as_ref()
            .map_or_else(CommitCounter::default, |f| f.commit)
    }

    fn src(&self) -> Rectangle<f64, Buffer> {
        self.frosted
            .as_ref()
            .map_or_else(Rectangle::default, |f| f.src)
    }

    fn geometry(&self, _scale: Scale<f64>) -> Rectangle<i32, Physical> {
        self.shown()
    }

    fn location(&self, _scale: Scale<f64>) -> Point<i32, Physical> {
        self.shown().loc
    }

    // Opaque but for its rounded corners and hairline (and while it fades in), within its clip.
    fn opaque_regions(&self, _scale: Scale<f64>) -> OpaqueRegions<i32, Physical> {
        // A pane hugging a corner shows the window through it, inside the arc.
        if self.frosted.is_none() || self.alpha < 1.0 || self.bend.hug.is_some() {
            return OpaqueRegions::default();
        }
        OpaqueRegions::from_slice(&opaque(
            self.outer(),
            self.geometry,
            self.look.radius,
            self.clip,
        ))
    }

    fn alpha(&self) -> f32 {
        self.alpha
    }

    fn kind(&self) -> Kind {
        Kind::Unspecified
    }
}

impl<R: Renderer + GlesAccess> RenderElement<R> for GlassElement {
    fn draw(
        &self,
        frame: &mut R::Frame<'_, '_>,
        _src: Rectangle<f64, Buffer>,
        dst: Rectangle<i32, Physical>,
        damage: &[Rectangle<i32, Physical>],
        opaque_regions: &[Rectangle<i32, Physical>],
    ) -> Result<(), R::Error> {
        let Some(frosted) = &self.frosted else {
            return Ok(());
        };
        let size = frosted.texture.size().to_f64();
        let src = frosted.src;
        let crop = (
            (src.loc.x / size.w) as f32,
            (src.loc.y / size.h) as f32,
            (src.size.w / size.w) as f32,
            (src.size.h / size.h) as f32,
        );
        let uniforms = super::shaders::uniforms(self, dst, crop);
        R::gles_frame(frame)
            .render_texture_from_to(
                &frosted.texture,
                src,
                dst,
                damage,
                opaque_regions,
                ORIENT,
                self.alpha,
                Some(&frosted.program),
                &uniforms,
            )
            .map_err(R::gles_error)
    }

    fn underlying_storage(&self, _renderer: &mut R) -> Option<UnderlyingStorage<'_>> {
        None
    }
}
