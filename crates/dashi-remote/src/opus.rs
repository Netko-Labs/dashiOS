//! libopus, the system's shared library (BSD-3-Clause, `opus` on Fedora), for the remote's voice: one decoder at
//! 16 kHz, one channel, which is what the remote sends and what Dashi's voice hears (docs/tv/notes/remote.md,
//! "Voice"). Only the four calls it needs are bound; the tests also bind the encoder, to make their own packets.

use std::ffi::{c_int, c_uchar, c_void};
use std::ptr::NonNull;

/// The rate decoded to: Dashi's voice hears 16 kHz.
pub(crate) const RATE: i32 = 16_000;
/// The samples in one of the remote's packets: 20 ms.
pub(crate) const FRAME: usize = 320;
/// The most one call may give back: 120 ms, Opus's longest packet.
const MOST: usize = 1920;

#[link(name = "opus")]
unsafe extern "C" {
    fn opus_decoder_create(rate: i32, channels: c_int, error: *mut c_int) -> *mut c_void;
    fn opus_decode(
        decoder: *mut c_void,
        data: *const c_uchar,
        len: i32,
        pcm: *mut i16,
        frame_size: c_int,
        decode_fec: c_int,
    ) -> c_int;
    fn opus_decoder_destroy(decoder: *mut c_void);
}

/// One stream's decoder. Each utterance gets a new one, so nothing of one is heard in the next.
pub(crate) struct Decoder(NonNull<c_void>);

// SAFETY: the decoder's state is only ever used through `&mut self`, from one thread at a time; libopus keeps no
// state outside it.
unsafe impl Send for Decoder {}

impl Decoder {
    pub(crate) fn new() -> Option<Self> {
        let mut error: c_int = 0;
        // SAFETY: a valid rate and channel count, and `error` is a live int for the call.
        let decoder = unsafe { opus_decoder_create(RATE, 1, &raw mut error) };
        NonNull::new(decoder).filter(|_| error == 0).map(Self)
    }

    /// The samples of one packet; with none, the decoder's guess at the one that was lost (20 ms of it).
    pub(crate) fn decode(&mut self, packet: Option<&[u8]>) -> Option<Vec<i16>> {
        let mut pcm = vec![0i16; MOST];
        let (data, len, frame) = match packet {
            // libopus would take an empty packet for a lost one.
            Some([]) => return None,
            Some(packet) => (
                packet.as_ptr(),
                i32::try_from(packet.len()).ok()?,
                MOST as c_int,
            ),
            None => (std::ptr::null(), 0, FRAME as c_int),
        };
        // SAFETY: the decoder is live; `data` points at `len` readable bytes or is null with 0 (loss concealment);
        // `pcm` has room for `frame` samples of one channel, and `frame` is never more than its length.
        let got = unsafe { opus_decode(self.0.as_ptr(), data, len, pcm.as_mut_ptr(), frame, 0) };
        let got = usize::try_from(got).ok()?;
        pcm.truncate(got);
        Some(pcm)
    }
}

impl Drop for Decoder {
    fn drop(&mut self) {
        // SAFETY: made by `opus_decoder_create` and destroyed once, here.
        unsafe { opus_decoder_destroy(self.0.as_ptr()) }
    }
}

#[cfg(test)]
pub(crate) mod encode {
    //! Packets made here, from a made-up sound, for the tests: never anyone's voice.
    use super::*;

    const VOIP: c_int = 2048;

    #[link(name = "opus")]
    unsafe extern "C" {
        fn opus_encoder_create(
            rate: i32,
            channels: c_int,
            application: c_int,
            error: *mut c_int,
        ) -> *mut c_void;
        fn opus_encode(
            encoder: *mut c_void,
            pcm: *const i16,
            frame_size: c_int,
            data: *mut c_uchar,
            max: i32,
        ) -> i32;
        fn opus_encoder_destroy(encoder: *mut c_void);
    }

    /// 20 ms packets of a 440 Hz tone, as the remote would send them.
    pub(crate) fn tone(packets: usize) -> Vec<Vec<u8>> {
        let mut error: c_int = 0;
        // SAFETY: valid arguments, and `error` is a live int.
        let encoder = unsafe { opus_encoder_create(RATE, 1, VOIP, &raw mut error) };
        assert!(!encoder.is_null() && error == 0, "an encoder");
        let mut out = Vec::new();
        for n in 0..packets {
            let pcm: Vec<i16> = (0..FRAME)
                .map(|i| {
                    let t = (n * FRAME + i) as f64 / f64::from(RATE);
                    (8000.0 * (t * 440.0 * std::f64::consts::TAU).sin()) as i16
                })
                .collect();
            let mut packet = vec![0u8; 94];
            // SAFETY: `pcm` holds one 20 ms frame of one channel; `packet` has room for 94 bytes.
            let len = unsafe {
                opus_encode(
                    encoder,
                    pcm.as_ptr(),
                    FRAME as c_int,
                    packet.as_mut_ptr(),
                    94,
                )
            };
            assert!(len > 0, "a packet");
            packet.truncate(len as usize);
            out.push(packet);
        }
        // SAFETY: made above, destroyed once.
        unsafe { opus_encoder_destroy(encoder) };
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_packet_is_twenty_ms_and_a_lost_one_is_guessed_at() {
        let mut decoder = Decoder::new().expect("a decoder");
        let packets = encode::tone(3);
        for packet in &packets {
            assert_eq!(
                decoder.decode(Some(packet)).map(|pcm| pcm.len()),
                Some(FRAME)
            );
        }
        assert_eq!(decoder.decode(None).map(|pcm| pcm.len()), Some(FRAME));
        assert_eq!(
            decoder.decode(Some(&[])),
            None,
            "an empty packet is no packet"
        );
    }
}
