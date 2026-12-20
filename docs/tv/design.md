# Dashi TV: the design

A spin of Dashi for a TV or a large display. It runs on a Mac mini M2 Pro and is
driven from the sofa with an Apple TV Remote and nothing else.

**Status, 2026-12-17.** Built, and seen working in the VM: the TV's own shell, its home and settings, the
login, the lock and every prompt worked with a remote, the remote's buttons and its touch surface. Sections that say "built"
describe the code; the rest, and everything marked *to prove*, is a plan.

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
| Video decoding | The hardware decoder accepts H.264, HEVC and VP9, not AV1. Library decodes in software today: H.264, HEVC and VP9 by FFmpeg, AV1 by dav1d (`docs/play.md`, D1730) | The hardware decoder for what it accepts; AV1 stays in software |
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
changes (D1701, D1710, built). It listens only to a remote that is paired and trusted, and
only to BlueZ's own word for it. It splits what it reads:

- **Clicks** become real key presses, from a virtual keyboard that can send only a fixed
  list of keys. They work in every app and in the login screen, with no round trip through the
  shell. They count as a person's hands for consent (`input-origin`,
  `docs/compositor-ipc.md`), which nothing an agent sends does.
- **Touch** is arrow keys: a swipe is one to three presses of a direction, and Center chooses. So it is on every
  screen of Dashi's own, the login screen and the lock included, and nothing has to ask for it.
- **In an app** the shell asks for `pointer` on `/run/dashi-remote/touch.sock`, and touch is a trackpad, "Dashi
  Remote Trackpad", with the center button its click: the pointer's speed, tapping and two fingers to scroll are
  libinput's. It holds for as long as the connection does. The remote sends its touches in clumps, so they are
  played 24 ms late by the remote's own clock (`glide.rs`).
- **The pointer is drawn only in an app** (`cursor-shown`, `docs/compositor-ipc.md`; D1713).
- **An app may say what touch is for** while it is in front (D1724). The shell listens on
  `$XDG_RUNTIME_DIR/dashi-tv.sock` (the person's alone, 0600; `television/lib/app-touch.ts`). An app connects and
  sends one line of JSON each time its screen changes kind, `{"app": "<its windows' app id>", "touch": "steps"}`
  or `"pointer"`; the word holds while the connection does, and goes when the app closes it or ends. `steps`
  gives the app arrow keys and Enter and no pointer; `pointer` the trackpad and a pointer drawn. A line that is
  no such word ends the connection (512 bytes a line and 20 lines a second at most, 16 connections). The kernel
  says who is on the connection (SO_PEERCRED), and a word counts only while that process, or one it started
  (an app's Metal host), has a window with that app id: no program speaks for another's window.

**Home and Power** are bindings the compositor takes before any app, full screen or not. **Siri** is the shell's while
it is held (`held-keys`): Dashi listens ("Voice", below).

Target: the highlight moves within 90 ms of a swipe crossing its threshold (*to prove*).

| Button | Press | Hold | Twice |
| --- | --- | --- | --- |
| Directions | One step; stops at the edge | Repeats | |
| Swipe | On the home, up to three steps; in an app, the pointer; in one of Dashi's own with a page for a TV ("Apps"), steps | | |
| Center | Choose; in an app, click | | |
| Back | One level up; from the home, to its rest; from an app's first page, to the home. Where something is typed, takes a character away. In an app, Esc | Clears what is typed | |
| TV/Home | The home, from anywhere | Control Center (plan) | Switch apps (plan) |
| Play/Pause | Play or pause, from anywhere | | |
| Siri | | Listens while held (built, D1732) | |
| Volume, Mute | The mini's sound | Volume repeats | |
| Power | The screen off; any press lights it again | | |

Every hold and double press will also have a place on screen. Back and Home never approve anything.

**Without a keyboard.** The login screen finds and pairs the remote by itself, then asks for
three pictured buttons to be sure it is yours. If the remote is lost, a restart offers a
replacement, guarded by a recovery code. *To prove* before anyone relies on it.

**Signing in** (D1702, D1712, built: `TvLogin`, `@dashi/ui/tv`). A screen of the TV's own, not the desktop's, in
three scenes. The lock is the same screen, and says Unlock.

1. **Rest:** the wallpaper, the clock, and the house's tiles to read. Any button wakes it and does nothing else.
2. **Who is here:** the faces, the ring on who signed in last. Below them the house, whose lights work before
   anyone signs in (D1703), then Text, Contrast, Restart and Shut Down (the last two on a second press).
3. **The PIN or the password,** beside that person's face. With a PIN, twelve large round keys, the ring on 5, so
   no digit is more than two steps away; "Use password" is under them. Otherwise, or after it, the letters: digits,
   an alphabet, Shift, symbols, Space, Erase and the last key, Sign In.

Directions or a swipe move the ring, and Center chooses; held, it repeats Erase alone. Back takes the last character
away and, held, all of them; from an empty field it goes one scene up. A minute without a press goes back to rest
and forgets what was typed. A real keyboard types from any scene.

- The PIN is the one that answers administrators' prompts. Five wrong ones in a row turn it off until the password
  is given. After a PIN the vault stays shut until the password (`docs/signin.md`).
- The ring shows the room which keys are chosen.
- Accents and other alphabets are not on the keys.
- Pairing a remote from the login screen is not built: pair it once with `bluetoothctl` (pair, then trust).
- The mini may start with no screen at all (D1704).

**Prompts** (built: `TvPrompt`). An administrator's prompt, and choosing a PIN, cover the screen with the same keys:
what is asked on the left, the keys on the right. Back from an empty field cancels.

**The home** (D1708, built: `@dashi/ui/tv`, `src/television/`). What there is after signing in; there is no
desktop behind it. One ring, moved by directions or a swipe; a pointer works too.

- The house on top, then what plays, then the apps, those opened most first, then Settings, Restart and Shut
  Down (the last two on a second press within three seconds).
- An app opens over the whole screen. The TV button comes back, and the app goes on running: it has a dot, and
  Close is below it, by Down. When an app's last window closes, the home is there.
- Back from the home, or three minutes without a press, leaves the wallpaper, the date and a large clock. The
  words move a few points every minute, for OLED screens.

**The wallpaper** (D1714, D1715, built). The seven Yuzu prints, each with its loop (D1666 to D1670). On a TV a
print moves unless the person chooses Static: on the login screen (Tidepool's loop, the picture first, which
stays where the loop won't play), under the lock, on the home and at its rest, and behind a prompt. It stands
still under an app and while the screen is off, and nothing is decoded then (`television/lib/motion.ts`).
Reduce Motion keeps the picture. The prints keep their full colour (D1670), so what is read line by line (the
keys, Settings, a prompt) lies on the sheet's wash twice. None of Dashi's screens draws the wallpaper itself: each is clear where it
shows, and the compositor draws it under them in place of the apps they cover (`curtain`,
`docs/compositor-ipc.md`).

**Apps** (D1716 to D1723; built for Files, Packages, Calendar, Photos and films). One of Dashi's apps
has a page of its own on a TV: the same app and data as on a desktop, laid out for the remote and looking
like the home and Settings. Another app is still its own window under a pointer, unless it says otherwise:
an app with screens of both kinds (a browser: its own screens take a ring, a web page a pointer) tells the
shell which shows ("The remote", D1724), and the pointer comes and goes with it.

- **The page** (`@dashi/ui/tv`: `TvPage`). The title and, under it, what this page is in; the time; what the app shows;
  and a bottom line saying what Center and Back do here, with where the ring is among what there is ("3 of
  24") at its end. Dark's ground, not the wallpaper: it is a window. No lights to close or zoom it by.
- **The grid** (`TvGrid`). Tiles as wide as the home's, five across: a picture 96 points square over a name of
  two lines. Two rows show; they stand still until the ring reaches an edge, then move one row. Directions
  stop at the edges (`gridMove`).
- **The remote.** Directions or a swipe step the ring, Center chooses, Back goes one level up, and held they
  say it once. No pointer is drawn (`television/lib/apps.ts`, `isTvNative`: the shell goes by the app whose
  window is in front, and by that app's own word when it has said one, D1724). Back from the first page leaves for the home with the app as it was; its tile there
  has the dot, and brings it back where it was left. The TV button does the same from anywhere. A window an
  app opens over itself (a picture Files opens in Photos) gives way to that app when it closes, not to the
  home (`Television.opened`, `left`).
- **Files** (`apps/files/lib/tv/`). First the Places: Home, Documents, Downloads, Pictures, Music, Videos, then
  the drives that are in. A folder is a grid of what it holds, a picture as its thumbnail (a film is its kind's icon, D1723); Center
  goes into a folder or opens a file in its app (a picture in Photos, among that folder's pictures; a film in Library, playing
  at once; Back from either is Files again); Back goes up, to the tile it left from. An empty folder
  says "Nothing in this folder". It only finds and opens: nothing is moved, renamed or deleted from a sofa
  yet (D1717). Under a folder's name is what it is in ("Home  ›  Pictures"); a place itself says "Places".
- **One thing's page** (`TvDetail`). Its picture beside what it is and who made it, and how it stands ("Installed
  for you", "Installing 42%" with a bar). Under them a row of buttons, the ring on one (`rowMove`); then four
  facts side by side, and what is said about it at length, four lines of it.
- **A question** (`TvQuestion`). What a desktop asks in a sheet, a page asks in its own place: the question, its
  lines, and the answers as buttons. Cancel is first, so the ring starts on it; Back cancels. What failed is said
  the same way, with OK.
- **Typing** (`TvTyping`, `typingStep`). What is typed, over the login screen's keys, the last saying what
  typing is for ("Search"). Back takes a letter away, held it takes them all, and with nothing typed it goes up.
- **Packages** (`apps/software/lib/tv/`, D1718). First the shelves: Recommended, Trending, Popular, New,
  Categories, Installed, Updates (with how many wait) and Search. A shelf is a grid of apps, thirty at most, each
  its icon and name; Categories is a grid of Flathub's ten. An app's page has Get, or Open and Remove…, with
  Update first when one waits, and Stop while a change runs; the bottom line of a grid says what is running
  ("Installing VLC 42%"). Remove… asks first, and so does Get… for an app that reaches far, saying why. Updates
  lists "Update all apps" where several wait, each app, the system's packages as one tile that asks first (the
  TV's own prompt takes the PIN or password), and "Restart to finish". Search types a name and shows what Flathub
  finds. It is the desktop's store, queue and catalog; only Flathub's apps: no packages from Fedora or a COPR,
  no sources, no menu bar applets (a TV has no menu bar), and removing an app keeps its data.
- **A month** (`TvMonth`, `monthStep`). Its weeks under the weekdays' letters, seven across from the region's first
  day, each day a cell 60 points by 46: today on an ink disc, a dot under a day with something on it,
  the days of the months before and after muted. The ring is on a day and goes a day sideways, a week up or
  down; past the month's edge the next month is shown. Beside the month is what the app says of that day.
- **A list** (`TvList`). Rows of a name over a line about it, each after a bar in its own colour. With the ring it
  is walked, five rows showing; without, it is only read, and its last line says how many more there are.
- **Calendar** (`apps/calendar/lib/tv/`, D1719). First the month, the ring on today, and beside it the chosen day's
  events (when, and in which calendar, after that calendar's colour), so the page is read without a press. The
  title is the month, and under it the day in words. Center opens the day: its events as a list, what lasts all
  day first, and Left and Right change the day. Center on an event opens its page: its day and time, how it
  repeats, its calendar, where, its alert and its notes, and Delete…, which asks first (a repeat asks which of
  its times, as the desktop does). After a day's events is "New event…": its name is typed with the remote, and
  it lasts that day, in the calendar the desktop would put it in. Back goes up a page; from another month it
  goes to today first, then out. With no event anywhere the list says where calendars come from (`.ics` files
  in `~/.local/share/dashi/calendars`). Nothing else is edited from a sofa: no times, repeats, alerts or
  calendars, and a delete can't be taken back there.
- **A grid of pictures** (`TvPictures`). Tiles that are their picture: 164 points by 108, five across, the
  picture cropped to fill and the ring round it. With names (an album: its name and "12 photos" under its
  cover) two rows show; bare (an album's pictures) three. A tile with no picture wears its name instead.
- **One picture** (`TvPicture`). The whole screen, black, the picture fitted whole. A line at the foot (its name; its day and what the buttons do; "3 of 24") shows on arrival and on
  any press, and goes after three seconds. A new picture fades in over the old (`MOTION.long`); with Reduce
  Motion it cuts.
- **A film** (`TvFilm`). The whole screen, black, the film's pictures in an `Embed` (docs/play.md). Bare
  while it plays. A press shows a line at its foot for three seconds, and it stays while the film is
  paused: its name, how it stands and what the buttons do, its times ("12:04 · −1:18:22") and a bar of how
  far through it is. A short list sits over the film's right (280 points) for what to choose mid-film, a
  mark before the one in use. Behind the line and the list the film is darkened (black at `OPACITY.strong`):
  the wallpaper's veil is too thin over a bright picture. With no film to see, a sentence in its place says
  why, and what the buttons do under it. A tile of `TvPictures` may wear a bar at its foot, how far through
  it is.
- **Photos** (`apps/photos/`, D1720; on a TV only). First the albums: the Pictures folder itself, then each
  folder under it that holds pictures (three folders deep, hidden ones and links left out), newest picture
  first, each under its newest picture. An album is its pictures, oldest first; the bottom line says the
  ring's picture's name and day. Center shows the picture: Left and Right step and stop at the ends, Center
  plays the album (six seconds each, round to the first, passing over what can't be shown) and pauses it, and
  Back returns to the grid with the ring on the picture last shown. While it plays the screen stays on (the
  portal's Inhibit); behind the home or put away it stops. With no pictures the page says where they go.
  A tile is a small copy of the picture and a large or turned one is shown from a screen's copy, both made by
  ImageMagick and kept in `~/.cache/dashi/photos`; what it can't read (a camera's raw file; HEIC without
  ImageMagick's reader) is a tile with its name, and says "can't be shown on this TV". Nothing is moved,
  deleted or edited, and films in an album are not shown yet.
- **Library** (`apps/library/`, D1722, D1723; on a TV only). The films in Videos and the folders under it
  (three deep, hidden ones and links left out), each a wide tile: a frame from a tenth of the way in, its
  name, and its length under it. A film begun comes first, the latest first, with
  a bar of how far through it is and "1 h 12 min left"; the rest follow by name. With no films the page
  says where they go. A film this TV can't decode is a tile with its name that says "Can't be played here",
  and its page says which decoder is missing. Center plays the film on the whole screen (`TvFilm`), from
  five seconds before where it was left, and the bottom line says how to start over. While it plays:
  Center pauses and plays, Left and Right step ten seconds and keep stepping while held, Up or Down opens
  the list (Start from the beginning; Subtitles: Off and each track; Sound, when the film has more than
  one), Back stops and returns to the films with the ring on that one. Where a film was left is kept
  (`~/.local/state/dashi/library.json`) once it is twenty seconds in, and forgotten within thirty seconds
  of its end; a film that ends returns to the films too. The screen stays on while a film plays (the
  portal's Inhibit) and may rest when it is paused, stopped or behind the home. The remote's Play pauses and
  plays it too: while a film is on the screen Library is a player on the bus (MPRIS, `lib/mpris.ts`, D1729),
  and the shell sends that key to the player of the app in front first, so a video paused in a browser behind
  Library stays paused. The volume buttons are the TV's, as everywhere. The film itself is `dashi-play`'s (docs/play.md): Library starts one a film and it
  ends with the film or with Library.

**Settings** (built, D1756). Sections down the left, a coloured knob each (Display, Sound, Network, Bluetooth, Date
& Time, Voice & Agent, Home, Wallpaper & Look, Sign-in & PIN, Updates, About), the lit one's rows on the right, six at
a time, scrolling. Up and Down choose a section; Right (or Center) goes into it; there Up and Down choose a row, Left
and Right change it in place, Center opens a row that opens (a network, the time zone), and Back (or Left on a row
that doesn't change) goes back to the sections, then home. The ring passes over a row that only tells (a cable's
address, today's date), and the foot says what the lit row does. A row with a few choices shows them as steps under
it while it is lit. The rows the desktop also has are its settings, in the same file.

- **Display**: Screen size (Larger, Default, Smaller, Smallest: the screen's scale, one up from the TV's own, about
  720 points tall, and one and two down; kept per monitor as the desktop keeps a chosen scale, and the home lays
  itself out again at once, D1754), Resolution and Refresh rate from the screen's modes (asked about on a "Keep this
  change?" page the remote answers, and back by itself after 15 s, as on the desktop), Night Shift (Off, On, or 9 PM
  to 7 AM), text size, when the screen turns off.
- **Network**: each cable and its address, Wi-Fi on or off, the network in use and those in range; Center joins one,
  asking for its password with the TV's keys when it takes one. The password goes to NetworkManager only.
- **Date & Time**: setting the clock from the network, the time zone (typed as a city with the TV's keys; the cities
  it names are listed under the field, each with its country, offset and the time there; OK takes the first, Left
  from the keys goes to the list to choose another, D1757), 24-hour time, today. Both system ones ask on the TV's
  polkit prompt. A prompt that takes nothing secret (a city) has no lock over its question.
- **Voice & Agent** (D1758, D1764, D1765): who answers, Claude Code or Fireworks (Left and Right), and whether it can:
  Claude Code signed in (and, when it isn't, a row that says how: `ssh` in from a computer and run `claude auth
  login`), Fireworks' key there (and, when it isn't, where it goes), Hold Siri to talk (off, holding Siri does nothing), the language
  (English), what the agent may do, each Yes, Ask first or No (open apps and films Yes, quit apps Ask first, change
  settings Ask first, use the web No), and Forget what was asked. Yes runs a step with no Allow card, Ask first
  shows the card for it, No refuses it and the agent says so on the band; the web Yes hands Claude Code its own web
  search and reading (Fireworks has only Dashi's tools), and Yes or Ask first lets either use Toasti through
  Dashi's website tools (D1765). Forgetting empties the assistant's conversation and the words kept of what was asked.
- **Sound** (D1759): the volume (Left and Right step it a tenth), Dashi's voice (the `speak` set, with its size: Center
  gets it, Center stops a fetch that goes on from there later, and Center twice removes it), and where sound plays.
- **Bluetooth** (D1760): the radio, the Siri Remote with its battery, the person's devices (Left and Right go
  Connected, Not connected, Forget, and a second Right forgets), Look for devices, and those in range (Center pairs
  one). A pairing's question is a line (a code to compare, a code to type on the device) or the TV's keys (a code to
  type here). Nothing leaves the person without the remote they hold: the radio doesn't turn off while the remote is
  connected, and a remote is forgotten only while another is connected, on a second Center; a new one pairs from its
  own Back and Volume Up. A Siri Remote is known by BlueZ's Modalias, as dashi-remote knows it.
- **Home** (D1761): the Home Assistant hub's address and token, typed with the TV's keys (the token on hidden keys,
  and never shown again: the line says "Saved"), and the tiles, listed from the hub once asked, each Shown or Hidden.
  `dashi-home-configure` writes `/etc/dashi/home.json` as root through polkit (`dev.dashi.home.policy`: reading
  what it says without the token is anyone's at the screen; changing it or listing the house takes an
  administrator, so the TV's PIN prompt), then restarts `dashi-home`.
- **Updates** (D1762): what the desktop's look for updates last found and how long ago, and Look now; nothing is
  installed. The TV keeps the same record as the desktop, and doesn't look by itself.
- **Wallpaper & Look**: the wallpaper, Live or Static, contrast, motion. **Sign-in &
  PIN**: automatic sign-in, the PIN, and Lock after (D1763: Never, when the screen turns off, 15 minutes or an hour
  later; `idle.lockAfterSeconds`). **About** (D1763): the TV's name, Dashi's version, the computer (its device tree's
  model, else its firmware's), memory, storage free, and Restart on a second Center.
- Not yet: a hidden network, fitting the picture to the
  screen. Those sections say so.

**The house** (D1703, built). `dashi-home` shows a few things from Home Assistant, and works some of them. `/etc/dashi/home.json`, root's alone (mode 0600), says which (Settings › Home writes it; by hand, restart the
service after changing it):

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
the file says. People, alarms and cameras are never shown. The token stays in the service: the TV's home gets
names and states. When the hub stops answering, the tiles say so rather than what was last true. Without the file
there are no tiles.

**Voice** is heard only while Siri is held, through `dashi-voice` (built; decisions.md D1732 to D1735). The remote's
own microphone arrives whole (notes/remote.md, "Voice"): `dashi-remote` decodes it and hands it to the person at the
TV's `dashi-voice` (`listen` with `"microphone": "remote"`; D1731). The TV's shell asks for it while Siri is down
(`src/television/lib/voice/`, loaded once the home is up), and shows it in a band low on the screen (`TvVoice`):

- **Listening:** the words as they come, the room's loudness round the mark. What plays is turned down to 30 %
  (PipeWire, D1734), not paused, and comes back as the band goes. The home's bottom row (Settings, Restart, Shut
  Down) slides away under the band; the home and apps are dimmed a little, a film not at all.
- **Let go:** the words are done by rule, in English only for now (D1735): open an app; play a film by name (Library,
  started with its path); pause, resume; go home; search the web or open a site in Toasti; volume up, down, mute; the
  time, the date, and what is on today (the person's calendars). What was done stays about 3 s ("Playing Cloud
  Ferry"); an answer is said aloud, its words lit as they are said, and stays until Dashi stops speaking.
- **Anything else** is an agent's (D1753): Dashi's own assistant, as the desktop's (`agents/assistant/`), driven by
  Claude Code headless in Dashi's agent sandbox with the person's own sign-in (or the harness Settings › Agents
  names), or by Fireworks' DeepSeek V4.1 Flash in Dashi's own loop with the person's key in
  `~/.config/dashi/keys/fireworks` (D1764; the one Settings › Voice & Agent names, Fireworks while none is named and
  its key is there), on the agents' MCP server, which the TV starts the first time it is asked (`src/television/lib/agent/`).
  The band says what it is doing ("Asking Claude", then its own lines and steps); after 8 s it goes and a chip at
  the top, "Dashi is working on it", stays until what came of it brings the band back. The last thing it said is
  the answer, said aloud. A tool that must ask first is a card over the band's place, Not now or the one that goes
  ahead, its ring moved with Left and Right; a yes counts only if the person's own press chose it (`input-origin`).
  Siri pressed again stops it; it stops itself after two minutes. Signed out, it says "Sign Claude in first"; with
  no harness, "Claude Code isn't on this TV"; Fireworks without its key, refusing it or not answering says that. On a TV the tools find no Dock, Spaces, menu bar, Helium or machine
  panes, and words, a login chosen from several and "your turn" are answered no.
- **Every phase ends:** nothing heard is "I didn't catch that"; no listening models, no remote's microphone, or the
  service gone, a sentence on the band. Held more than a minute, it is let go of; no words 10 s after letting go, the
  band gives up.
- **Not while locked:** Siri does nothing on the lock screen, so the lock keeps the calendar and the apps behind it.
- **Dashi's voice** (the `speak` set) is fetched only when the person says so: the first answer of a session without
  it is shown, not said, and offers it ("Get Dashi's Voice", "Not Now") on a surface that takes the keys.

A TV's sound comes out of the TV: when the session starts and whenever a screen's sound output appears, it is made
the default (D1733). A VM has no remote's microphone: `DASHI_TV_MICROPHONE=default` in the shell's environment makes
the listen use the default one, so a test can speak into a PipeWire source of its own.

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
glyphs. New here are five apps, written as `.dashicon` files in `docs/tv/icons/` (Photos' and Library's, now
built, are with the shell's own in `packages/shell/icons/`), and the marks for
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

- **A shell of its own, not a mode** (D1708, built). The session supervisor runs
  `packages/shell/src/television/main.tsx` where the `dashi-tv` package is installed. It takes the settings,
  screens, power, lock, password sheet, notifications and portal from the desktop shell's own pieces
  (`src/boot/`); the desktop's bars, Spaces, launcher and agents never start.
- **Directional focus goes in mirin.** Today an arrow goes to the previous or next member of
  a group (`focus/keys.rs`, `move_in_group`), whatever is beside it on screen. A new opt-in
  mode picks by position, remembers each row's place and scrolls it into view. The TV's controls
  go in `@dashi/ui`.
- **Video** (built, D1721; docs/play.md) is a separate GStreamer process, `dashi-play`, that decodes and
  hands frames to a window through mirin's `Embed`, which exists for this: software frames, fitted to the
  screen before they are sent, dropped and counted when the window is behind. A 1080p film costs about
  0.4 of a core on the M2 Pro. Whether 4K stays smooth that way is still *to prove* (not measured on a real
  4K film, and no decoder hands over its own frames yet); the fallback is a surface of its own for the
  video.
- **Apps** fill the screen, one in front (D1708, built), at about 720 points tall (D1709); touch is the pointer,
  but in Dashi's own with a page for a TV, which lay themselves out in the TV's 540 points and step a ring (D1716).
- **Packages:** a `dashi-tv` package over Aurora, which keeps its own kernel, firmware and Mesa.
  Unattended updates wait for a tested way back.

## Once signed in

`docs/signin.md`: a TV can sign someone in by itself when it starts. With that, whoever holds the remote uses that
person's session, and only administrators' prompts ask for the PIN.

## The order of work

Each step is shown on the TV before the next starts. The risky ones are first.

| # | Step | Size | Done when |
| --- | --- | --- | --- |
| 0 | Bench the remote (`bench/remote.py`, then `notes/remote.md`, "Owner bench") | S | Buttons and touch arrive, and come back after an hour idle |
| 1 | `dashi` installs and shows a picture on ARM; an ARM VM for tests (the VM is done) | L | The login screen is on the TV |
| 2 | `dashi-remote` (its buttons are done), pairing in the login screen | L | Cold start to a test grid with only the remote |
| 3 | Playback (built for 1080p: `dashi-play`, with subtitles and dropped frames counted; 4K and an hour's run are left) | L | A 4K film for an hour, with captions, dropped frames counted |
| 4 | The TV's shell (built): directional focus in mirin is left | L | Home, a long row, a sheet, and back to the same item |
| 5 | Library (built, for films in Videos), Now playing, Jellyfin, Control Center, search | L | Find and resume a film without a keyboard |
| 6 | Other apps, pointer mode, voice (built: D1732), agents | L | Leave a game with Home; speak a search; refuse a request |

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
   The house is on the login screen and on the home (D1712).
3. **TV power:** buy a USB CEC adapter, reinstall with newer firmware, or use the TV's own remote.
4. **The button table,** Home's hold and double press above all.
5. **Children:** limits are only advice until each child has a separate account.
