//! The compositor as the shell meets it: the real binary, headless (no GPU),
//! in a runtime folder of its own.
// Tests may unwrap and touch files (H12 covers the compositor, not its tests).
#![allow(clippy::unwrap_used, clippy::disallowed_methods)]

#[path = "../support"]
mod support {
    pub mod client;
    pub mod compositor;
}

mod agent;
mod agent_direct;
mod decorations;
mod fixtures;
mod fresh;
mod glass;
mod ipc;
mod locks;
mod pointer;
mod popups;
mod screen_spaces;
mod screens;
mod session;
mod spaces;
mod switching;
mod virtual_screen;
mod wallpapers;
mod windows;
