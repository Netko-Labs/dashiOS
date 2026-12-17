//! `wallpaper`: what the shell asks for, loaded off the loop (a picture's
//! decode on a thread, a video in GStreamer) and shown once it is ready.

use std::path::{Path, PathBuf};

use smithay::reexports::calloop::channel;

use crate::{
    ipc::protocol::{Event, WallpaperParams},
    state::Dashi,
};

use super::{
    fit::Mode,
    layer::{Frame, show_frame},
    motion, video,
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
    /// `wallpaper {path, mode, dim?, motion?} | {video, mode} | {paused}`.
    pub(crate) fn set_wallpaper(&mut self, params: &WallpaperParams) -> Result<(), String> {
        if params.motion.is_some()
            && (params.path.is_none()
                || params.video.is_some()
                || params.paused.is_some()
                || params.dim.is_some())
        {
            return Err("motion needs an undimmed print".into());
        }
        if let Some(paused) = params.paused {
            if let Some(motion) = &self.wallpaper.motion {
                let _ = motion.send(paused);
            }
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
            self.load_picture(path, mode, keep, params.motion)?;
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
        self.wallpaper.motion = None;
        self.wallpaper.player = None;
        for token in self.wallpaper.sources.drain(..) {
            self.loop_handle.remove(token);
        }
        self.wallpaper.generation
    }

    fn load_picture(
        &mut self,
        path: PathBuf,
        mode: Mode,
        keep: f64,
        scene: Option<dashi_yuzu::Print>,
    ) -> Result<(), String> {
        let generation = self.replace_wallpaper();
        let (sender, receiver) = channel::sync_channel::<Result<Frame, String>>(1);
        let (control, commands) = std::sync::mpsc::channel();
        let paused = self.wallpaper.paused;
        let source = path.clone();
        std::thread::Builder::new()
            .name("wallpaper-picture".into())
            .spawn(move || {
                #[expect(
                    clippy::disallowed_methods,
                    reason = "runs on the wallpaper-picture thread, off the loop"
                )]
                let picture = match image::open(&source) {
                    Ok(picture) => picture.into_rgba8(),
                    Err(error) => {
                        let _ = sender.send(Err(error.to_string()));
                        return;
                    }
                };
                let frame = Frame {
                    width: picture.width() as i32,
                    height: picture.height() as i32,
                    rgba: dimmed(picture.into_raw(), keep),
                };
                if let Some(scene) = scene {
                    motion::play(scene, frame, sender, commands, paused);
                } else {
                    let _ = sender.send(Ok(frame));
                }
            })
            .map_err(|error| error.to_string())?;

        let mut first = true;
        let token = self
            .loop_handle
            .insert_source(receiver, move |event, _, state| {
                let channel::Event::Msg(decoded) = event else {
                    return;
                };
                if state.wallpaper.generation != generation || (!first && state.wallpaper.paused) {
                    return;
                }
                match decoded {
                    Ok(frame) => {
                        state.wallpaper.mode = mode;
                        show_frame(&mut state.wallpaper.shown, frame);
                        if first {
                            first = false;
                            state.ipc.emit(Event::Wallpaper {
                                path: path.to_string_lossy().into_owned(),
                                ok: true,
                                error: None,
                            });
                        }
                    }
                    Err(error) => state.wallpaper_failed(&path, &error),
                }
            })
            .map_err(|error| error.to_string())?;
        self.wallpaper.sources.push(token);
        self.wallpaper.motion = scene.map(|_| control);
        Ok(())
    }

    fn play_video(&mut self, path: PathBuf, mode: Mode) -> Result<(), String> {
        let generation = self.replace_wallpaper();
        let (frames, frame_source) = channel::sync_channel::<Frame>(1);
        let (status, status_source) = channel::channel::<video::Status>();
        let player = video::Player::start(&path, frames, status)?;
        if self.wallpaper.paused {
            player.set_paused(true);
        }
        self.wallpaper.player = Some(player);
        let frame_token = self
            .loop_handle
            .insert_source(frame_source, move |event, _, state| {
                let channel::Event::Msg(frame) = event else {
                    return;
                };
                if state.wallpaper.generation != generation {
                    return;
                }
                state.wallpaper.mode = mode;
                show_frame(&mut state.wallpaper.shown, frame);
            });
        let shown = path.clone();
        let status_token = self
            .loop_handle
            .insert_source(status_source, move |event, _, state| {
                let channel::Event::Msg(status) = event else {
                    return;
                };
                if state.wallpaper.generation != generation {
                    return;
                }
                match status {
                    video::Status::Playing => state.ipc.emit(Event::Wallpaper {
                        path: shown.to_string_lossy().into_owned(),
                        ok: true,
                        error: None,
                    }),
                    video::Status::Failed(error) => {
                        state.wallpaper.player = None;
                        state.wallpaper_failed(&shown, &error);
                    }
                }
            });
        self.wallpaper.sources.extend(frame_token.ok());
        self.wallpaper.sources.extend(status_token.ok());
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
