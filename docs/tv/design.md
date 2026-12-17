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
| Packages | Every Dashi package builds here, `dashi-term` included, and the desktop runs in an ARM VM (2026-12-17). Installed on the mini the same day: the login screen starts and draws on its GPU; no screen was connected, so its picture is *to prove* | Split the session out of the `dashi` package: a TV needs neither Terminal nor the desktop's 220 packages |

## The remote

Any Siri Remote pairs over Bluetooth LE, but this kernel has no driver for it. Others have read its
buttons, touch and microphone on Linux, with different recipes for each model; some models stay silent
until they are sent a command.

**The owner's is the silver USB-C remote (A2854),** the one to start with: its four direction buttons
still work if touch doesn't. The black glass model (A1513, A1962) has no direction buttons, so it
depends on touch.

On 2026-12-17 the A2854 paired here, and all thirteen buttons, touch and voice frames arrived with no
command (`notes/remote.md`). Waking after an idle hour is *to prove*.

**`dashi-remote`**, a small Rust system service, reads the paired remote across login and session
changes (D1701; the buttons are built, touch is not). It listens only to a remote that is paired and trusted, and
only to BlueZ's own word for it. It splits what it reads:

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

**Signing in** (D1700, D1702, built). The remote is enough, and a keyboard still works. Three scenes over one
print, one press apart; Back goes the other way.

1. **At rest:** the print sharp, the date and a 112-point clock on its quiet side, up to four tiles that only
   tell, "Press any button to sign in". The words move a few points every minute, for OLED screens. The press
   that wakes it does nothing else.
2. **Welcome home:** a row of faces, five at a time; the home's tiles; Text size, Contrast, Restart and Shut
   Down (the last two on a second press within three seconds). Up and Down go to what is nearest. A tile that
   can't be worked has no ground and the ring passes it by.
3. **The keys:** digits, an alphabet, and Shift, symbols, Space, Erase and Sign In. Center chooses; held, it
   repeats Erase alone. Back takes the last character away, and from an empty field goes back to the faces.
   After a wrong password the ring is at "a" again.

Turning the TV off and on brings the login screen back at rest; the mini may start with no screen at all (D1704).

A minute without a key goes back to rest and forgets what was typed. Letters from a real keyboard start the
password from any scene, and Return then signs in. The `dashi-tv` package turns all this on; the desktop's login
screen is untouched.

- It is the account's own password: no second code to keep or to guess. The ring shows the room which letters
  are chosen. A short password of digits is quickest, and the weakest.
- Accents and other alphabets are not on the keys. The choice of session isn't either: the last one used starts.
- Pairing a remote from the login screen is not built: pair it once with `bluetoothctl` (pair, then trust).
- What follows is the desktop, which a remote can't work yet (step 4).

**The home** (D1703, built). `dashi-home` shows a few things from Home Assistant on the login screen, and works
some of them before anyone signs in. `/etc/dashi/home.json`, root's alone (mode 0600), says which; restart the
service after changing it:

```json
{
  "url": "http://homeassistant.local:8123",
  "token": "a long-lived access token (Home Assistant: your profile, Security)",
  "show": [
    { "entity": "light.sofa", "name": "Sofa lamp" },
    { "entity": "switch.coffee", "control": true },
    { "entity": "climate.living_room" },
    { "entity": "lock.front_door" }
  ]
}
```

The first five are shown. Lights and scenes can be worked, like the switch on the wall (`"control": false` stops
that). A plug, a fan or a helper only with `"control": true`. Locks, doors, covers and heating only tell, whatever
the file says. People, alarms and cameras are never shown. The token stays in the service: the login screen gets
names and states. When the hub stops answering, the tiles say so rather than what was last true. Without the file
there are no tiles.

**Voice** starts with the C920's microphone, through `dashi-voice`, and only while Siri is held. The
remote's own microphone comes later, once its audio arrives whole.

## The screens

Three levels at most: Home or Ambient, then one activity, then one surface over it.

- **Home:** Resume, large, on the left; the next event and the agents' result on the right; the
  Dock below; Search, Controls and the profile above.
- **Ambient:** a print, the clock, up to three cards. It moves every minute and goes black after
  ten, to protect OLED screens.
- **Now playing, Control Center, Search and voice, Switch apps, Settings, Profiles.**

**It looks like Dashi.** The brand as it stands on `v10/night-merge` (Yuzu, D1620): the seven
prints, Ristretto's night tones, Frost with no white rim (D1380), the bowl. Home and Ambient share
one print, Tidepool to begin with: going Back from Home clears the glass off it. Focus is the same
lavender ring as the desktop's, with a 2.5 % lift, and nothing lights up. No tilting posters. Reduce
Motion keeps the ring and drops the rest.

- **Ambient** wears the lock's clock (LK-2), in the print's own hue. It sits at the left, not the top
  centre: the prints keep that side quiet, and from the sofa the figures must not cross a picture.
- **Control Center** is the desktop's (CC-1, D1622) made larger: Now Playing on top, knobs in their
  Settings pane's colour while on, a lying Sound slider that Left and Right move.
- The film and photo pictures in the mockup are Dashi's prints standing in for real ones.

**Icons** are v2 (`docs/design.html`, IC-1 to IC-10): one object in one Ristretto colour that fills the
squircle, on milk by day and espresso by night, with its own drawings for 32 and 16 px. The picture
never changes: an app that runs has a dot under its name, and those are the apps Switch apps lists. Cards lead
with the app's symbolic glyph on a 34 disc, as notifications do; Control Center's knobs wear the Settings panes'
glyphs. New here are five apps, written as `.dashicon` files in `docs/tv/icons/`, and the marks for
Captions and the 10-second skips.

| App | Colour | Idea |
| --- | --- | --- |
| Library | maroon | A length of film through the squircle, play in its frame |
| Music | pink | Two notes under one beam |
| Photos | green, a yellow spark | One print: two hills under the sun, its white foot |
| Ambient | peach | A round paper lantern, hung from the top |
| Apps | lavender | Four places, the last one empty |

Maroon was the one colour no app owned. The others share theirs (Components, Packages, Calculator,
Notes) and are told apart by shape. They move to `packages/shell/icons/` with step 4.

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

## Once signed in

`docs/signin.md`: a TV can sign someone in by itself when it starts, and a PIN answers administrators' prompts with
the remote. With both, whoever holds the remote uses that person's session, and only what asks needs the PIN.

## The order of work

Each step is shown on the TV before the next starts. The risky ones are first.

| # | Step | Size | Done when |
| --- | --- | --- | --- |
| 0 | Bench the remote (`bench/remote.py`, then `notes/remote.md`, "Owner bench") | S | Buttons and touch arrive, and come back after an hour idle |
| 1 | `dashi` installs and shows a picture on ARM; an ARM VM for tests (the VM is done) | L | The login screen is on the TV |
| 2 | `dashi-remote` (its buttons are done), pairing in the login screen | L | Cold start to a test grid with only the remote |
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
2. **Login.** Decided 2026-12-17: people sign in, with the remote ("Signing in", above).
   Whether lights may be worked before anyone does is also yours: yes, for those you list.
3. **TV power:** buy a USB CEC adapter, reinstall with newer firmware, or use the TV's own remote.
4. **The button table,** Home's hold and double press above all.
5. **Children:** limits are only advice until each child has a separate account.
