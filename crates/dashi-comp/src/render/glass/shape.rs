//! A pane's shape on screen: what it draws (the pane and its hairline, or what its cut keeps)
//! and which part of that is opaque.

use smithay::utils::{Physical, Point, Rectangle, Size};

use super::element::Clip;

/// What a pane at `pane` draws, its hairline `keel` pixels wide, shown inside `cut`: the pane and
/// its hairline, the hairline only along the edges the cut keeps (an edge it crosses is cut
/// straight). Empty when the cut keeps nothing.
pub(super) fn outer(
    pane: Rectangle<i32, Physical>,
    cut: Option<Rectangle<i32, Physical>>,
    keel: i32,
) -> Rectangle<i32, Physical> {
    let (left, top) = (pane.loc.x, pane.loc.y);
    let (right, bottom) = (left + pane.size.w, top + pane.size.h);
    let Some(cut) = cut else {
        return Rectangle::new(
            pane.loc - Point::from((keel, keel)),
            pane.size + Size::from((2 * keel, 2 * keel)),
        );
    };
    let (cut_right, cut_bottom) = (cut.loc.x + cut.size.w, cut.loc.y + cut.size.h);
    let from = |kept: bool, edge: i32, at: i32| if kept { edge } else { at };
    let x0 = from(cut.loc.x <= left, left - keel, cut.loc.x.max(left));
    let y0 = from(cut.loc.y <= top, top - keel, cut.loc.y.max(top));
    let x1 = from(cut_right >= right, right + keel, cut_right.min(right));
    let y1 = from(cut_bottom >= bottom, bottom + keel, cut_bottom.min(bottom));
    Rectangle::new((x0, y0).into(), ((x1 - x0).max(0), (y1 - y0).max(0)).into())
}

/// The opaque part of a pane at `pane` drawn in `outer` (relative to `outer`): its solid bands,
/// within what is drawn, cut to what its clip keeps whole. Never an empty rectangle.
pub(super) fn opaque(
    outer: Rectangle<i32, Physical>,
    pane: Rectangle<i32, Physical>,
    radius: f64,
    clip: Option<Clip>,
) -> Vec<Rectangle<i32, Physical>> {
    let drawn = Rectangle::from_size(outer.size);
    let bands = solid(pane.size, radius)
        .into_iter()
        .map(move |band| Rectangle::new(band.loc + (pane.loc - outer.loc), band.size))
        .filter_map(move |band| band.intersection(drawn))
        .filter(|band| !band.is_empty());
    let Some(clip) = clip else {
        return bands.collect();
    };
    // What the clip keeps whole, relative to `outer`: its rect less its corners' reach.
    let reach = clip.radii.0.max(clip.radii.1).ceil() as i32;
    let kept = Rectangle::new(
        clip.rect.loc - outer.loc + Point::from((0, reach)),
        clip.rect.size - Size::from((0, 2 * reach)),
    );
    bands
        .filter_map(|band| band.intersection(kept))
        .filter(|band| !band.is_empty())
        .collect()
}

/// A pane's solid part: all but its rounded corners, as up to three bands. Never an empty
/// one (a radius of 0): an empty rectangle reaches the display as an empty damage clip, and it
/// refuses the frame (EINVAL), again and again.
fn solid(size: Size<i32, Physical>, radius: f64) -> Vec<Rectangle<i32, Physical>> {
    let r = (radius.ceil() as i32).clamp(0, size.w.min(size.h) / 2);
    let band = |x: i32, y: i32, w: i32, h: i32| Rectangle::new((x, y).into(), (w, h).into());
    [
        band(0, r, size.w, size.h - 2 * r),
        band(r, 0, size.w - 2 * r, r),
        band(r, size.h - r, size.w - 2 * r, r),
    ]
    .into_iter()
    .filter(|band| !band.is_empty())
    .collect()
}

#[cfg(test)]
#[path = "shape_tests.rs"]
mod tests;
