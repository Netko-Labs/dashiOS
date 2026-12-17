//! `wallpaper`: what the shell asks for, loaded off the loop (a picture's
//! decode on a thread, a video in GStreamer) and shown once it is ready.

use std::path::{Path, PathBuf};

use smithay::{
    backend::{allocator::Fourcc, renderer::element::memory::MemoryRenderBuffer},
    reexports::calloop::channel,
    utils::Transform,
};

use crate::{
    ipc::protocol::{Event, WallpaperParams},
    state::Dashi,
};

use super::{
    fit::Mode,
    layer::{Shown, show_frame},
    video,
};

/// A picture or video path from a request: absolute, and a file that is there.
fn existing_file(value: &str, key: &str) -> Result<PathBuf, String> {
    if value.contains('\0') {
        return Err(format!("`{key}` must be a path"));
    }
    let path = PathBuf::from(value);
    if !path.is_absolute() {
        return Err(format!("`{key}` must be absolute"));
    }
    if !path.is_file() {
        return Err(format!("{}: no such file", path.display()));
    }
    Ok(path)
}

/// Every pixel's colour scaled by `keep` (alpha kept), on the decode thread: `dim` 0.2 keeps four fifths.
fn dimmed(mut rgba: Vec<u8>, keep: f64) -> Vec<u8> {
    if keep < 1.0 {
        for px in rgba.as_chunks_mut::<4>().0 {
            for channel in &mut px[..3] {
                *channel = (f64::from(*channel) * keep).round() as u8;
            }
        }
    }
    rgba
}

impl Dashi {
    /// `wallpaper {path, mode, dim?} | {video, mode} | {paused}`.
    pub(crate) fn set_wallpaper(&mut self, params: &WallpaperParams) -> Result<(), String> {
        if let Some(paused) = params.paused {
            self.wallpaper.paused = paused;
            if let Some(player) = &self.wallpaper.player {
                player.set_paused(paused);
            }
            return Ok(());
        }
        let mode = params.mode.unwrap_or(Mode::Fill);
        if let Some(path) = &params.path {
            let keep = 1.0 - params.dim.map_or(0.0, |dim| dim.get());
            let path = existing_file(path, "path")?;
            self.load_picture(path, mode, keep);
        } else if let Some(path) = &params.video {
            let path = existing_file(path, "video")?;
            self.play_video(path, mode)?;
        } else {
            return Err("wallpaper needs path, video, or paused".into());
        }
        Ok(())
    }

    /// Drop whatever drove the old wallpaper (a picture still decoding, a video).
    fn replace_wallpaper(&mut self) -> u64 {
        self.wallpaper.generation += 1;
        self.wallpaper.player = None;
        for token in self.wallpaper.sources.drain(..) {
            self.loop_handle.remove(token);
        }
        self.wallpaper.generation
    }

    fn load_picture(&mut self, path: PathBuf, mode: Mode, keep: f64) {
        let generation = self.replace_wallpaper();
        let (sender, receiver) = channel::channel::<Result<(i32, i32, Vec<u8>), String>>();
        let source = path.clone();
        let spawned = std::thread::Builder::new()
            .name("wallpaper-picture".into())
            .spawn(move || {
                #[expect(
                    clippy::disallowed_methods,
                    reason = "runs on the wallpaper-picture thread, off the loop"
                )]
                let decoded =
                    image::open(&source)
                        .map_err(|error| error.to_string())
                        .map(|picture| {
                            let rgba = picture.to_rgba8();
                            let (w, h) = (rgba.width() as i32, rgba.height() as i32);
                            (w, h, dimmed(rgba.into_raw(), keep))
                        });
                let _ = sender.send(decoded);
            });
        if spawned.is_err() {
            return self.wallpaper_failed(&path, "no thread to decode the picture on");
        }
        let token = self
            .loop_handle
            .insert_source(receiver, move |event, _, state| {
                let channel::Event::Msg(decoded) = event else {
                    return;
                };
                if state.wallpaper.generation != generation {
                    return;
                }
                match decoded {
                    Ok((w, h, rgba)) => {
                        let buffer = MemoryRenderBuffer::from_slice(
                            &rgba,
                            Fourcc::Abgr8888,
                            (w, h),
                            1,
                            Transform::Normal,
                            None,
                        );
                        state.wallpaper.shown = Some(Shown {
                            buffer,
                            size: (w, h),
                        });
                        state.wallpaper.mode = mode;
                        state.ipc.emit(Event::Wallpaper {
                            path: path.to_string_lossy().into_owned(),
                            ok: true,
                            error: None,
                        });
                    }
                    Err(error) => state.wallpaper_failed(&path, &error),
                }
            });
        if let Ok(token) = token {
            self.wallpaper.sources.push(token);
        }
    }

    fn play_video(&mut self, path: PathBuf, mode: Mode) -> Result<(), String> {
        let generation = self.replace_wallpaper();
        let (frames, frame_source) = channel::sync_channel::<video::Frame>(1);
        let (errors, error_source) = channel::channel();
        let player = video::Player::start(&path, frames, errors, self.wallpaper.paused)?;
        self.wallpaper.player = Some(player);
        let shown = path.clone();
        let mut first = true;
        let frame_token = self
            .loop_handle
            .insert_source(frame_source, move |event, _, state| {
                let channel::Event::Msg(frame) = event else {
                    return;
                };
                if state.wallpaper.generation != generation
                    || state.wallpaper.player.is_none()
                    || (state.wallpaper.paused && !first)
                {
                    return;
                }
                state.wallpaper.mode = mode;
                show_frame(&mut state.wallpaper.shown, frame);
                if first {
                    first = false;
                    state.ipc.emit(Event::Wallpaper {
                        path: shown.to_string_lossy().into_owned(),
                        ok: true,
                        error: None,
                    });
                }
            });
        let error_token = self
            .loop_handle
            .insert_source(error_source, move |event, _, state| {
                let channel::Event::Msg(error) = event else {
                    return;
                };
                // Several pipeline elements can report the same failure.
                if state.wallpaper.generation == generation
                    && state.wallpaper.player.take().is_some()
                {
                    state.wallpaper_failed(&path, &error);
                }
            });
        self.wallpaper.sources.extend(frame_token.ok());
        self.wallpaper.sources.extend(error_token.ok());
        Ok(())
    }

    fn wallpaper_failed(&mut self, path: &Path, error: &str) {
        tracing::warn!(path = %path.display(), error, "the wallpaper could not be shown");
        self.ipc.emit(Event::Wallpaper {
            path: path.to_string_lossy().into_owned(),
            ok: false,
            error: Some(error.to_string()),
        });
    }
}

#[cfg(test)]
mod tests {
    use super::dimmed;

    #[test]
    fn a_photo_dimmed_by_a_fifth_keeps_four_fifths_of_its_light_and_its_alpha() {
        let picture = vec![255, 100, 0, 255, 10, 20, 30, 128];
        assert_eq!(dimmed(picture, 0.8), vec![204, 80, 0, 255, 8, 16, 24, 128]);
        assert_eq!(dimmed(vec![1, 2, 3, 4], 1.0), vec![1, 2, 3, 4]);
    }
}
