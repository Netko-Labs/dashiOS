//! One frame's worth of shared memory, as the embed's host reads a software frame: BGRA, four bytes a pixel, rows
//! packed, exactly as long as the box is large. It starts opaque black, and a picture smaller than the box is
//! written where it fits, so the bars round a film are black without being written each frame.

use std::fs::File;

use rustix::{
    fs::{MemfdFlags, ftruncate, memfd_create},
    io::pwrite,
};

use crate::fit::Fitted;

/// A frame's pixels: BGRA rows `stride` bytes apart.
pub(crate) struct Pixels<'a> {
    pub data: &'a [u8],
    pub stride: usize,
}

/// One frame's worth of shared memory.
pub(crate) struct Slot {
    pub id: u64,
    pub file: File,
    pub width: u32,
    pub height: u32,
    /// Whether the host has its descriptor.
    pub known: bool,
    /// The host reads it still.
    pub busy: bool,
    /// Where the picture was last written; the rest is black.
    drawn: Option<Fitted>,
}

fn write_all(file: &File, mut bytes: &[u8], mut offset: u64) -> rustix::io::Result<()> {
    while !bytes.is_empty() {
        let wrote = pwrite(file, bytes, offset)?;
        if wrote == 0 {
            return Err(rustix::io::Errno::IO);
        }
        bytes = &bytes[wrote..];
        offset += wrote as u64;
    }
    Ok(())
}

impl Slot {
    /// A buffer of `width` × `height` opaque black pixels, in memory only.
    pub(crate) fn new(id: u64, width: u32, height: u32) -> rustix::io::Result<Self> {
        let file = File::from(memfd_create("dashi-play-frame", MemfdFlags::CLOEXEC)?);
        ftruncate(&file, u64::from(width) * 4 * u64::from(height))?;
        let slot = Self {
            id,
            file,
            width,
            height,
            known: false,
            busy: false,
            drawn: None,
        };
        slot.blacken()?;
        Ok(slot)
    }

    fn blacken(&self) -> rustix::io::Result<()> {
        let row: Vec<u8> = [0, 0, 0, 255].repeat(self.width as usize);
        (0..u64::from(self.height))
            .try_for_each(|y| write_all(&self.file, &row, y * row.len() as u64))
    }

    /// The picture at `at`; the bars round it are black from before, or made so when the picture has moved.
    pub(crate) fn write(&mut self, pixels: &Pixels<'_>, at: Fitted) -> rustix::io::Result<()> {
        if self.drawn.is_some_and(|drawn| drawn != at) {
            self.blacken()?;
        }
        self.drawn = Some(at);
        let row = at.width as usize * 4;
        let stride = u64::from(self.width) * 4;
        let start = u64::from(at.y) * stride + u64::from(at.x) * 4;
        let needed = pixels.stride * (at.height as usize).saturating_sub(1) + row;
        if pixels.data.len() < needed {
            return Err(rustix::io::Errno::INVAL);
        }
        // The picture as wide as the box and packed as tightly: one write.
        if at.width == self.width && pixels.stride == row {
            return write_all(&self.file, &pixels.data[..row * at.height as usize], start);
        }
        (0..at.height as usize).try_for_each(|y| {
            write_all(
                &self.file,
                &pixels.data[y * pixels.stride..y * pixels.stride + row],
                start + y as u64 * stride,
            )
        })
    }
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::FileExt;

    use super::*;

    fn read(slot: &Slot) -> Vec<u8> {
        let mut bytes = vec![0; slot.width as usize * 4 * slot.height as usize];
        slot.file.read_exact_at(&mut bytes, 0).unwrap();
        bytes
    }

    #[test]
    fn a_new_buffer_is_opaque_black_and_exactly_its_size() {
        let slot = Slot::new(1, 4, 3).unwrap();
        assert_eq!(slot.file.metadata().unwrap().len(), 48);
        assert!(read(&slot).chunks(4).all(|pixel| pixel == [0, 0, 0, 255]));
    }

    #[test]
    fn a_picture_is_written_where_it_fits_and_the_rest_stays_black() {
        let mut slot = Slot::new(1, 4, 4).unwrap();
        // Two pixels by two, rows twelve bytes apart (four of padding).
        let data = [[9u8; 8].as_slice(), &[1; 4], &[7; 8]].concat();
        slot.write(
            &Pixels {
                data: &data,
                stride: 12,
            },
            Fitted {
                x: 1,
                y: 1,
                width: 2,
                height: 2,
            },
        )
        .unwrap();
        let bytes = read(&slot);
        let pixel = |x: usize, y: usize| bytes[(y * 4 + x) * 4];
        assert_eq!(
            [pixel(1, 1), pixel(2, 1), pixel(1, 2), pixel(2, 2)],
            [9, 9, 7, 7]
        );
        assert_eq!(
            [pixel(0, 0), pixel(0, 1), pixel(3, 1), pixel(3, 3)],
            [0, 0, 0, 0]
        );
    }

    #[test]
    fn a_picture_that_moved_leaves_no_trace_where_it_was() {
        let mut slot = Slot::new(1, 2, 2).unwrap();
        slot.write(
            &Pixels {
                data: &[5; 8],
                stride: 8,
            },
            Fitted {
                x: 0,
                y: 0,
                width: 2,
                height: 1,
            },
        )
        .unwrap();
        slot.write(
            &Pixels {
                data: &[6; 8],
                stride: 8,
            },
            Fitted {
                x: 0,
                y: 1,
                width: 2,
                height: 1,
            },
        )
        .unwrap();
        assert_eq!(
            read(&slot),
            [[0, 0, 0, 255, 0, 0, 0, 255].as_slice(), &[6; 8]].concat()
        );
    }

    #[test]
    fn pixels_shorter_than_the_picture_are_refused() {
        let mut slot = Slot::new(1, 2, 2).unwrap();
        assert!(
            slot.write(
                &Pixels {
                    data: &[5; 8],
                    stride: 8
                },
                Fitted {
                    x: 0,
                    y: 0,
                    width: 2,
                    height: 2
                }
            )
            .is_err()
        );
    }
}
