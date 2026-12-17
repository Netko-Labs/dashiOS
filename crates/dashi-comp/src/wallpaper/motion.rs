//! A Yuzu print starts with its lossless opening frame, including when the
//! shell has paused playback. The renderer and its clock both sleep on pause.

use std::{
    sync::mpsc::{Receiver, RecvTimeoutError},
    time::{Duration, Instant},
};

use dashi_yuzu::{FPS, HEIGHT, PERIOD, Print, WIDTH};
use smithay::reexports::calloop::channel::SyncSender;

use super::layer::Frame;

const INTERVAL: Duration = Duration::from_nanos(1_000_000_000_u64.div_ceil(FPS as u64));

/// Replacing the wallpaper drops the command sender, waking a sleeping
/// worker immediately. A busy compositor only needs one pending frame.
pub(super) fn play(
    print: Print,
    still: Frame,
    frames: SyncSender<Result<Frame, String>>,
    commands: Receiver<bool>,
    mut paused: bool,
) {
    let (width, height) = (WIDTH as i32, HEIGHT as i32);
    if (still.width, still.height) != (width, height) {
        let _ = frames.send(Err(format!("motion requires a {width} × {height} print")));
        return;
    }
    if frames.send(Ok(still)).is_err() {
        return;
    }
    let mut drawing = None;
    let mut elapsed = Duration::ZERO;
    let mut tick = Instant::now();
    loop {
        if paused {
            let Ok(stop) = commands.recv() else { break };
            paused = stop;
            tick = Instant::now();
            continue;
        }
        let art = drawing.get_or_insert_with(|| print.prepare());
        match commands.recv_timeout(INTERVAL.saturating_sub(tick.elapsed())) {
            Ok(stop) => paused = stop,
            Err(RecvTimeoutError::Disconnected) => break,
            Err(RecvTimeoutError::Timeout) => {
                elapsed += tick.elapsed();
                tick = Instant::now();
                let index = (elapsed.as_nanos() * u128::from(FPS) / 1_000_000_000)
                    % u128::from(FPS * PERIOD);
                let frame = Frame {
                    width,
                    height,
                    rgba: art.frame(index as u32),
                };
                let _ = frames.try_send(Ok(frame));
            }
        }
    }
}
