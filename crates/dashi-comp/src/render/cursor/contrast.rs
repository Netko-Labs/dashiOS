//! A moving cursor uses the ordinary texture with reduced alpha. Smithay
//! 0.7's cursor plane copies the backing pixels directly and reuses them
//! across moves by id and commit. Give each shade its own id and premultiply
//! a small copy for that path. Never write to a client's buffer.

use std::collections::VecDeque;

use smithay::{
    backend::{
        allocator::Fourcc,
        renderer::{
            Renderer,
            element::{Element, Id, Kind, RenderElement, UnderlyingStorage, memory::MemoryBuffer},
            utils::CommitCounter,
        },
    },
    reexports::wayland_server::protocol::wl_shm::Format,
    utils::{Buffer, Physical, Rectangle, Scale, Transform},
    wayland::shm::with_buffer_contents,
};

/// Room for three shades each of two icons, e.g. an arrow and a text cursor.
const LIMIT: usize = 6;
const MAX_EDGE: i32 = 256;

#[derive(Default)]
pub(crate) struct Cache(VecDeque<Shade>);

#[derive(Clone)]
struct Shade {
    source: Id,
    commit: CommitCounter,
    alpha: f32,
    id: Id,
    pixels: Option<MemoryBuffer>,
}

pub(crate) struct MovingCursor<E> {
    inner: E,
    shade: Shade,
}

impl Cache {
    pub(crate) fn wrap<R: Renderer, E: RenderElement<R>>(
        &mut self,
        renderer: &mut R,
        inner: E,
    ) -> MovingCursor<E> {
        let shade = self.shade(&inner, || {
            copy(inner.underlying_storage(renderer)?, inner.alpha())
        });
        MovingCursor { inner, shade }
    }

    fn shade(
        &mut self,
        element: &impl Element,
        pixels: impl FnOnce() -> Option<MemoryBuffer>,
    ) -> Shade {
        if let Some(shade) = self.0.iter().find(|s| {
            s.source == *element.id()
                && s.commit == element.current_commit()
                && s.alpha == element.alpha()
        }) {
            return shade.clone();
        }
        let shade = Shade {
            source: element.id().clone(),
            commit: element.current_commit(),
            alpha: element.alpha(),
            id: Id::new(),
            pixels: pixels(),
        };
        if self.0.len() == LIMIT {
            self.0.pop_front();
        }
        self.0.push_back(shade.clone());
        shade
    }
}

/// Prepare only formats the cursor plane can use. Unsupported buffers
/// take the normal composited path with the same alpha.
fn copy(storage: UnderlyingStorage<'_>, alpha: f32) -> Option<MemoryBuffer> {
    let (mut pixels, rgba) = match storage {
        UnderlyingStorage::Memory(mem) => {
            let size = mem.size();
            if !fits(size.w, size.h) || !matches!(mem.format(), Fourcc::Abgr8888 | Fourcc::Argb8888)
            {
                return None;
            }
            let len = (size.w * size.h * 4) as usize;
            let pixels = MemoryBuffer::from_slice(mem.get(..len)?, Fourcc::Argb8888, size);
            (pixels, mem.format() == Fourcc::Abgr8888)
        }
        UnderlyingStorage::Wayland(buffer) => with_buffer_contents(buffer, |ptr, len, info| {
            if info.format != Format::Argb8888 || !fits(info.width, info.height) {
                return None;
            }
            let width = info.width as usize * 4;
            let height = info.height as usize;
            let (offset, stride) = rows(info.offset, info.stride, width, height, len)?;
            let mut pixels = MemoryBuffer::new(Fourcc::Argb8888, (info.width, info.height));
            for (row, dst) in pixels.chunks_exact_mut(width).enumerate() {
                // SAFETY: each row ends within the mapped pool checked above.
                // The new, disjoint destination has exactly one row of space.
                unsafe {
                    ptr.add(offset + row * stride)
                        .copy_to_nonoverlapping(dst.as_mut_ptr(), width);
                }
            }
            Some((pixels, false))
        })
        .ok()??,
    };
    for p in pixels.as_chunks_mut::<4>().0 {
        if rgba {
            p.swap(0, 2);
        }
        for channel in p {
            *channel = (f32::from(*channel) * alpha).round() as u8;
        }
    }
    Some(pixels)
}

/// The final row can end exactly at the end of the pool, without padding.
fn rows(
    offset: i32,
    stride: i32,
    width: usize,
    height: usize,
    len: usize,
) -> Option<(usize, usize)> {
    let offset = usize::try_from(offset).ok()?;
    let stride = usize::try_from(stride).ok()?;
    let end = offset
        .checked_add(stride.checked_mul(height.checked_sub(1)?)?)?
        .checked_add(width)?;
    (stride >= width && end <= len).then_some((offset, stride))
}

fn fits(width: i32, height: i32) -> bool {
    (1..=MAX_EDGE).contains(&width) && (1..=MAX_EDGE).contains(&height)
}

impl<E: Element> Element for MovingCursor<E> {
    fn id(&self) -> &Id {
        &self.shade.id
    }

    fn current_commit(&self) -> CommitCounter {
        self.inner.current_commit()
    }

    fn src(&self) -> Rectangle<f64, Buffer> {
        self.inner.src()
    }

    fn transform(&self) -> Transform {
        self.inner.transform()
    }

    fn geometry(&self, scale: Scale<f64>) -> Rectangle<i32, Physical> {
        self.inner.geometry(scale)
    }

    fn alpha(&self) -> f32 {
        self.inner.alpha()
    }

    fn kind(&self) -> Kind {
        Kind::Cursor
    }
}

impl<R: Renderer, E: RenderElement<R>> RenderElement<R> for MovingCursor<E> {
    fn draw(
        &self,
        frame: &mut R::Frame<'_, '_>,
        src: Rectangle<f64, Buffer>,
        dst: Rectangle<i32, Physical>,
        damage: &[Rectangle<i32, Physical>],
        opaque_regions: &[Rectangle<i32, Physical>],
    ) -> Result<(), R::Error> {
        self.inner.draw(frame, src, dst, damage, opaque_regions)
    }

    fn underlying_storage(&self, _: &mut R) -> Option<UnderlyingStorage<'_>> {
        let pixels = self.shade.pixels.as_ref()?;
        // The plane copies the full buffer, even for a viewport cropping
        // only the bottom or right edge. Leave cropped cursors to the GPU.
        (self.src() == Rectangle::from_size(pixels.size().to_f64()))
            .then_some(UnderlyingStorage::Memory(pixels))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use smithay::backend::renderer::element::solid::SolidColorRenderElement;

    #[test]
    fn both_colour_and_alpha_are_scaled_once_in_the_planes_channel_order() {
        for (format, bytes) in [
            (Fourcc::Abgr8888, [100, 50, 10, 200]),
            (Fourcc::Argb8888, [10, 50, 100, 200]),
        ] {
            let image = MemoryBuffer::from_slice(&bytes, format, (1, 1));
            let shade = copy(UnderlyingStorage::Memory(&image), 0.7).expect("small cursor");
            assert_eq!(shade.format(), Fourcc::Argb8888);
            assert_eq!(&*shade, &[7, 35, 70, 140]);
            assert_eq!(&*image, &bytes);
        }
        let large = MemoryBuffer::new(Fourcc::Argb8888, (MAX_EDGE + 1, 2));
        assert!(copy(UnderlyingStorage::Memory(&large), 0.8).is_none());
    }

    #[test]
    fn a_clients_padded_rows_must_fit_its_pool() {
        assert_eq!(rows(4, 12, 8, 2, 24), Some((4, 12)));
        assert_eq!(rows(4, 12, 8, 2, 23), None);
        assert_eq!(rows(0, 4, 8, 2, 24), None);
        assert_eq!(rows(-1, 12, 8, 2, 24), None);
        assert_eq!(rows(0, -1, 8, 2, 24), None);
        assert_eq!(rows(0, 12, 8, usize::MAX, 24), None);
    }

    #[test]
    fn the_plane_reuses_a_shade_when_only_the_position_changes() {
        let id = Id::new();
        let icon = |x, alpha, commit| {
            SolidColorRenderElement::new(
                id.clone(),
                Rectangle::new((x, 0).into(), (24, 24).into()),
                commit,
                [0.0, 0.0, 0.0, alpha],
                Kind::Cursor,
            )
        };
        let mut cache = Cache::default();
        let mut commit = CommitCounter::default();
        let original = cache.shade(&icon(0, 0.7, commit), || None);
        let moved = cache.shade(&icon(100, 0.7, commit), || panic!("already cached"));
        assert_eq!(original.id, moved.id);
        assert_ne!(original.id, id);
        assert_ne!(original.id, cache.shade(&icon(0, 0.8, commit), || None).id);
        for _ in 0..=LIMIT {
            commit.increment();
            assert_ne!(original.id, cache.shade(&icon(0, 0.7, commit), || None).id);
        }
        assert_eq!(cache.0.len(), LIMIT);
    }
}
