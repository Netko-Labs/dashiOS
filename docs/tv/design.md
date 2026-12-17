# Dashi TV: the design

A spin of Dashi for a TV or a large display. It runs on a Mac mini M2 Pro and is
driven from the sofa with an Apple TV Remote and nothing else.

**Status: proposal, 2026-12-17.** Nothing here is built. No TV and no remote has been
attached to the machine yet, so everything marked *to prove* is a plan, not a result.

- `mockup.html`: the screens, to click through (open it in a browser; arrow keys work).
- `notes/`: the research behind this page, with sources: `remote.md`, `platform.md`,
  `architecture.md`, `experience.md`. Where a note and this page differ, this page wins
  ("Where the notes disagreed").

## The idea

A home display that also plays your own media, not a streaming box.

- **Nobody watching:** a picture, a clock, and up to three quiet facts (the next shared
  event, the room, finished agent jobs). Each is opt-in, and nothing private is shown.
- **Someone picks up the remote:** Home, with what you were watching already in focus. One
  press resumes it.
- **What a TV box can't do:** work an agent did during the film is there afterwards, and can
  become the picture on the wall.

**What it is not.** Protected 4K and HDR from paid services will not play on this machine.
Netflix lists up to 1080p on Linux browsers, Prime Video SD, and Disney+ doesn't list Linux.
None has been tried here. Use the TV's own apps for those.

## The machine

Checked on this Mac mini (j474s, Aurora Fedora Remix 45, kernel 7.3.0-58, 16K pages).

| Area | Today | Plan |
| --- | --- | --- |
| Video decoding | The decoder accepts H.264, HEVC and VP9, not AV1 | Transcode AV1 on the server, or decode it in software |
| Picture | HDMI has lit a 1080p screen; 4K60 *to prove* | 4K60 SDR first. Dashi has no HDR path. 4K120 and VRR are experiments |
| TV power over HDMI (CEC) | **Blocked:** the display firmware is 13.5; the driver turns CEC on at 27 for this port | USB CEC adapter, or a newer Aurora install. The remote's own infrared may be enough (*to prove*) |
| Sound | HDMI card present; nothing played | Stereo, then 5.1/7.1 PCM once checked. No passthrough, no Atmos |
| Sleep | `s2idle` only; Bluetooth wake is disabled | Never sleep: turn the screen off. About 3.5 W with no screen |
| Packages | `dashi` requires `dashi-term`, which is x86_64 only | Split the session out of the `dashi` package |

## The remote

Any Siri Remote pairs over Bluetooth LE, but this kernel has no driver for it, and it sends
little or nothing useful until it is asked to. Others have read its buttons, touch and
microphone on Linux, with different recipes for each model.

**Start with the silver USB-C remote (A2854).** Its four direction buttons still work if touch
doesn't. The black glass model (A1513, A1962) has none, so it depends on touch.

**`dashi-remote`**, a small Rust system service, reads the paired remote across login and session
changes. It splits what it reads:

- **Clicks** become real key presses, from a virtual keyboard that can send only a fixed
  list of keys. They work in every app and in the login screen, with no round trip through the
  shell. They count as a person's hands for consent (`input-origin`,
  `docs/compositor-ipc.md`), which nothing an agent sends does.
- **Touch** goes as raw positions over a private socket to the greeter or the shell in front,
  never to apps. TypeScript turns it into steps, so thresholds stay out of Rust.

**Home, Back and Siri** are `held-keys`: the compositor already takes those before any app, full
screen or not. No new compositor request is needed.

Target: the highlight moves within 90 ms of a swipe crossing its threshold (*to prove*).

| Button | Press | Hold | Twice |
| --- | --- | --- | --- |
| Directions, or a swipe | One step; stops at the edge | Repeats | |
| Center | Choose | | |
| Back | One level up; from Home, to Ambient | | |
| TV/Home | Home, from anywhere | Control Center | Switch apps |
| Play/Pause | Play or pause, from anywhere | | |
| Siri | Opens voice search, not listening | Listens while held | |
| Volume, Mute | One owner: the TV or the mini, never both | Volume repeats | |
| Power | "Turn off the screen?" | | |

Every hold and double press also has a place on screen. The press that wakes the screen does
nothing else. Back and Home never approve anything.

**Without a keyboard.** The login screen finds and pairs the remote by itself, then asks for
three pictured buttons to be sure it is yours. If the remote is lost, a restart offers a
replacement, guarded by a recovery code. *To prove* before anyone relies on it.

**Voice** starts with the C920's microphone, through `dashi-voice`, and only while Siri is held. The
remote's own microphone comes later, once its audio arrives whole.

## The screens

Three levels at most: Home or Ambient, then one activity, then one surface over it.

- **Home:** Resume, large, on the left; the next event and the agents' result on the right; the
  Dock below; Search, Controls and the profile above.
- **Ambient:** picture, clock, up to three cards. It moves every minute and goes black after
  ten, to protect OLED screens.
- **Now playing, Control Center, Search and voice, Switch apps, Settings, Profiles.**

**It looks like Dashi.** Mochi's colours, squircles, Frost and bowl mark on true black. Focus is
the same lavender ring as the desktop's, with a 2.5 % lift and a lit edge. No tilting posters.
Reduce Motion keeps the ring and drops the rest.

**Icons** follow the desktop's rules (`docs/design.html`, IC-1 to IC-7). Every app sits on the
squircle, smoke by night, and the glass catches the glyph's colour while the app runs; what is lit in the
Dock is what Switch apps lists. Cards lead with the app's symbolic glyph on a 34 disc, as
notifications do. Everything else is a 16-grid glyph Dashi already has. New ones are five apps,
written as `.dashicon` files in `docs/tv/icons/`, and the player's marks and Captions.

| App | Colour | Idea |
| --- | --- | --- |
| Library | sapphire | A film, play cut through its cover; the next one behind the frost |
| Music | pink | Two notes under one beam |
| Photos | green | A print on top of the pile |
| Ambient | peach | A paper lantern left lit in the room |
| Apps | lavender | Four tiles, the last one faint |

They move to `packages/shell/icons/` with step 4. There, Music and Ambient each need an entry in
`hotaru.ts`'s `CLOSE` list: without one, the running light shows as a patch inside the glyph.

**Measures.** One 960 × 540 layout: output scale 4 at 4K, 2 at 1080p. The smallest words are
15 points (60 px at 4K), their small letters about 12 arcminutes high on a 55-inch TV at 3 m. Nothing but pictures
outside the middle 90 %.

## In the code

- **A session, not a mode.** "Dashi TV" is a second session entry running
  `packages/shell/src/tv/main.tsx`. It shares the supervisor, network, Bluetooth, sound, voice,
  agents, vault, lock and settings stores. The desktop's start-up is untouched.
- **Directional focus goes in mirin.** Today an arrow goes to the previous or next member of
  a group (`focus/keys.rs`, `move_in_group`), whatever is beside it on screen. A new opt-in
  mode picks by position, remembers each row's place and scrolls it into view. The TV's controls
  go in `@dashi/ui`.
- **Video** is a separate GStreamer process that decodes and hands frames to a window through
  mirin's `Embed`, which exists for this. Whether 4K stays smooth that way is *to prove*; the
  fallback is a surface of its own for the video.
- **Apps** run full screen, one at a time. Desktop apps and web pages get a pointer mode and a
  smaller scale than 4, or nothing fits.
- **Packages:** a `dashi-tv` package over Aurora, which keeps its own kernel, firmware and Mesa.
  Unattended updates wait for a tested way back.

## The order of work

Each step is shown on the TV before the next starts. The risky ones are first.

| # | Step | Size | Done when |
| --- | --- | --- | --- |
| 0 | Bench the remote (`notes/remote.md`, "Owner bench") | S | Buttons and touch arrive, and come back after an hour idle |
| 1 | `dashi` installs and shows a picture on ARM; an ARM VM for tests | L | The login screen is on the TV |
| 2 | `dashi-remote`, pairing in the login screen | L | Cold start to a test grid with only the remote |
| 3 | Playback | L | A 4K film for an hour, with captions, dropped frames counted |
| 4 | The TV session: directional focus, Home, Ambient | L | Home, a long row, a sheet, and back to the same item |
| 5 | Library, Now playing, Jellyfin, Control Center, search | L | Find and resume a film without a keyboard |
| 6 | Other apps, pointer mode, voice, agents | L | Leave a game with Home; speak a search; refuse a request |

**If step 0 fails** (no reports, or pairing again after every sleep), stop. The choices are then
a fix in BlueZ for this device, or another remote. The design fits any remote with
directions, Select, Back and Home, but it would no longer be an Apple TV Remote product.

## Where the notes disagreed

| Question | Chosen | Why |
| --- | --- | --- |
| Remote to keys, or to the shell? | Clicks as keys, touch to the shell | Keys reach every app and prove a person pressed them; touch loses its shape as keys |
| Hold Back: app switcher, or nothing? | Nothing | One way to each place; switching is Home twice |
| Scale 3 or 4 at 4K? | 4 | The type was sized for 3 m; scale 3 falls short |
| A fling keeps going? | No coasting at first | Easier to stop on the right item; try it once real touch works |

## For the owner

Reversible choices are made above. These are the owner's (`docs/decisions.md`, Part A):

1. **The promise:** a home display with your own media, not a streaming box.
2. **Login.** Recommended: start straight into a limited TV user, with the vault shut. Anyone in
   the room can then use it. The other choice is a profile and a password at every start.
3. **TV power:** buy a USB CEC adapter, reinstall with newer firmware, or use the TV's own remote.
4. **The button table,** Home's hold and double press above all.
5. **Children:** limits are only advice until each child has a separate account.
