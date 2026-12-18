//! The embed protocol's messages, version 1, as dashi-play uses them (mirin's docs/metal.md, "Embedded surfaces
//! (Linux)", is the specification): one message a packet on a `SOCK_SEQPACKET` socket, little-endian, a `u32` kind
//! first and its fields after it, no padding. Only software frames are sent (`SHM1`: tightly packed BGRA in shared
//! memory, which the host copies as each arrives).

/// The version `hello` names.
pub(crate) const VERSION: u32 = 1;
/// `SHM1`: a frame in shared memory, BGRA with a stride of exactly four bytes a pixel.
pub(crate) const SHM_BGRA: u32 = u32::from_le_bytes(*b"SHM1");
/// The most either side of a software frame may be, by the host's rule.
pub(crate) const MOST_SIDE: u32 = 16384;
/// The most bytes a frame may take, by the host's rule.
pub(crate) const MOST_BYTES: u64 = 128 * 1024 * 1024;

const HELLO: u32 = 1;
const FRAME: u32 = 2;
const RETIRE: u32 = 3;
const CONFIGURE: u32 = 16;
const RELEASE: u32 = 17;

/// A finished frame in buffer `buffer`, `width` × `height`.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) struct Frame {
    pub buffer: u64,
    pub width: u32,
    pub height: u32,
    pub sequence: u64,
}

/// What the host says that dashi-play acts on; the rest (the pointer, keys, `presented`) is skipped.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum FromHost {
    /// The box's size in device pixels.
    Configure { width: u32, height: u32 },
    /// The host no longer reads `buffer`.
    Release { buffer: u64 },
}

pub(crate) fn hello() -> Vec<u8> {
    [HELLO.to_le_bytes(), VERSION.to_le_bytes()].concat()
}

pub(crate) fn frame(frame: Frame) -> Vec<u8> {
    let mut out = Vec::with_capacity(48);
    out.extend(FRAME.to_le_bytes());
    out.extend(frame.buffer.to_le_bytes());
    out.extend(frame.width.to_le_bytes());
    out.extend(frame.height.to_le_bytes());
    out.extend(SHM_BGRA.to_le_bytes());
    // The stride, then no offset and no modifier: a software frame has neither.
    out.extend(frame.width.saturating_mul(4).to_le_bytes());
    out.extend(0u32.to_le_bytes());
    out.extend(0u64.to_le_bytes());
    out.extend(frame.sequence.to_le_bytes());
    out
}

pub(crate) fn retire(buffer: u64) -> Vec<u8> {
    let mut out = Vec::with_capacity(12);
    out.extend(RETIRE.to_le_bytes());
    out.extend(buffer.to_le_bytes());
    out
}

fn u32_at(packet: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_le_bytes(packet.get(at..at + 4)?.try_into().ok()?))
}

fn u64_at(packet: &[u8], at: usize) -> Option<u64> {
    Some(u64::from_le_bytes(packet.get(at..at + 8)?.try_into().ok()?))
}

/// One packet from the host. None for a kind dashi-play has no use for, and for one cut short.
pub(crate) fn from_host(packet: &[u8]) -> Option<FromHost> {
    match u32_at(packet, 0)? {
        CONFIGURE => Some(FromHost::Configure {
            width: u32_at(packet, 4)?,
            height: u32_at(packet, 8)?,
        }),
        RELEASE => Some(FromHost::Release {
            buffer: u64_at(packet, 4)?,
        }),
        _ => None,
    }
}

/// Whether a software frame of this size is one the host takes.
pub(crate) fn takes(width: u32, height: u32) -> bool {
    (1..=MOST_SIDE).contains(&width)
        && (1..=MOST_SIDE).contains(&height)
        && u64::from(width) * 4 * u64::from(height) <= MOST_BYTES
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hello_names_the_version() {
        assert_eq!(hello(), [1, 0, 0, 0, 1, 0, 0, 0]);
    }

    #[test]
    fn a_frame_is_forty_eight_bytes_in_the_specs_order() {
        let bytes = frame(Frame {
            buffer: 7,
            width: 1920,
            height: 1080,
            sequence: 9,
        });
        assert_eq!(bytes.len(), 48);
        assert_eq!(u32_at(&bytes, 0), Some(2));
        assert_eq!(u64_at(&bytes, 4), Some(7));
        assert_eq!(u32_at(&bytes, 12), Some(1920));
        assert_eq!(u32_at(&bytes, 16), Some(1080));
        assert_eq!(&bytes[20..24], b"SHM1");
        assert_eq!(u32_at(&bytes, 24), Some(7680));
        assert_eq!(u32_at(&bytes, 28), Some(0));
        assert_eq!(u64_at(&bytes, 32), Some(0));
        assert_eq!(u64_at(&bytes, 40), Some(9));
    }

    #[test]
    fn retire_names_its_buffer() {
        assert_eq!(retire(3), [3, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0]);
    }

    #[test]
    fn the_hosts_packets_are_read_and_the_rest_skipped() {
        let mut configure = 16u32.to_le_bytes().to_vec();
        configure.extend(1920u32.to_le_bytes());
        configure.extend(1080u32.to_le_bytes());
        configure.extend(2.0f32.to_le_bytes());
        assert_eq!(
            from_host(&configure),
            Some(FromHost::Configure {
                width: 1920,
                height: 1080
            })
        );
        let mut release = 17u32.to_le_bytes().to_vec();
        release.extend(5u64.to_le_bytes());
        assert_eq!(from_host(&release), Some(FromHost::Release { buffer: 5 }));
        // A key, `presented`, a kind from a later host.
        assert_eq!(from_host(&22u32.to_le_bytes()), None);
        assert_eq!(from_host(&999u32.to_le_bytes()), None);
    }

    #[test]
    fn a_packet_cut_short_is_skipped() {
        assert_eq!(from_host(&[]), None);
        assert_eq!(from_host(&[16, 0, 0]), None);
        assert_eq!(from_host(&[16, 0, 0, 0, 1, 0]), None);
        assert_eq!(from_host(&[17, 0, 0, 0, 1, 0, 0, 0]), None);
    }

    #[test]
    fn a_frame_the_host_would_refuse_is_not_made() {
        assert!(takes(1920, 1080));
        assert!(takes(3840, 2160));
        assert!(!takes(0, 1080));
        assert!(!takes(16385, 1));
        // 128 MiB is 33 554 432 pixels.
        assert!(!takes(8192, 4097));
    }
}
