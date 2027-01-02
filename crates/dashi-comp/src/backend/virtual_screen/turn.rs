//! A virtual screen's turns, by the rules of a real one (wakes.rs, backend/udev/frame.rs): at its
//! refresh while something changes, then asleep, looking once a second, until something wakes it.

use std::time::Duration;

use smithay::{
    reexports::{
        calloop::timer::{TimeoutAction, Timer},
        wayland_protocols::wp::presentation_time::server::wp_presentation_feedback,
    },
    utils::{Clock, Monotonic},
    wayland::presentation::Refresh,
};

use super::VirtualData;
use crate::{
    backend::{Backend, udev::frame_time},
    render,
    state::Dashi,
    wakes::Woke,
};

/// How often a sleeping screen still looks (and paces its clients' frame callbacks).
const ASLEEP_LOOK: Duration = Duration::from_secs(1);

fn with_virtual<T>(
    state: &mut Dashi,
    f: impl FnOnce(&mut Dashi, &mut VirtualData) -> T,
) -> Option<T> {
    match std::mem::take(&mut state.backend) {
        Backend::Virtual(mut data) => {
            let result = f(state, &mut data);
            state.backend = Backend::Virtual(data);
            Some(result)
        }
        other => {
            state.backend = other;
            None
        }
    }
}

/// Screen `index`'s next turn is in `after`, whatever was set before.
pub(super) fn schedule(state: &mut Dashi, index: usize, after: Duration) {
    let inserted =
        state
            .loop_handle
            .insert_source(Timer::from_duration(after), move |_, _, state| {
                state.wakes.frame_turn();
                with_virtual(state, |_, data| data.screens[index].next = None);
                turn(state, index);
                TimeoutAction::Drop
            });
    let token = match inserted {
        Ok(token) => token,
        Err(error) => return tracing::warn!(%error, "scheduling a virtual screen's turn"),
    };
    let replaced = with_virtual(state, |_, data| data.screens[index].next.replace(token)).flatten();
    if let Some(replaced) = replaced {
        state.loop_handle.remove(replaced);
    }
}

/// See what changed on the screen, tell its clients, and set the next turn.
fn turn(state: &mut Dashi, index: usize) {
    let looked = with_virtual(state, |state, data| {
        let sleeps = look(state, data, index);
        let screen = &mut data.screens[index];
        screen.asleep = sleeps;
        (screen.output.clone(), sleeps)
    });
    let Some((output, sleeps)) = looked else {
        return;
    };
    state.send_frames(&output);
    let after = if sleeps {
        ASLEEP_LOOK
    } else {
        frame_time(&output)
    };
    schedule(state, index, after);
}

/// What a frame would have changed, without drawing it; whether the screen may sleep.
fn look(state: &mut Dashi, data: &mut VirtualData, index: usize) -> bool {
    let VirtualData { renderer, screens } = data;
    let screen = &mut screens[index];
    let output = &screen.output;
    // Off in Displays: nothing shows on it.
    if !state.space.outputs().any(|shown| shown == output) {
        return true;
    }
    let elements = render::output_elements(state, renderer, output, true);
    match screen.damage.damage_output(1, &elements) {
        Ok((Some(_), states)) => {
            screen.frames += 1;
            screen.quiet.nudge();
            state.after_render(output, &states, None).presented(
                Clock::<Monotonic>::new().now(),
                Refresh::fixed(frame_time(output)),
                screen.frames,
                wp_presentation_feedback::Kind::empty(),
            );
            false
        }
        Ok((None, _)) => screen.quiet.idle_turn(),
        Err(error) => {
            tracing::warn!(%error, "a virtual screen's turn");
            true
        }
    }
}

/// Something but a frame woke the event loop: as `udev::wake_screens`, for virtual screens.
pub(crate) fn wake_screens(state: &mut Dashi, woke: Woke, aimed: &[String]) {
    let asleep = with_virtual(state, |_, data| {
        let mut asleep = Vec::new();
        for (index, screen) in data.screens.iter_mut().enumerate() {
            match woke {
                Woke::Poked => screen.quiet.stir(),
                _ if aimed.contains(&screen.output.name()) => screen.quiet.stir(),
                Woke::Client => screen.quiet.nudge(),
                Woke::Frames => continue,
                Woke::Other => {}
            }
            if std::mem::take(&mut screen.asleep) {
                asleep.push(index);
            }
        }
        asleep
    })
    .unwrap_or_default();
    for index in asleep {
        schedule(state, index, Duration::ZERO);
    }
}
