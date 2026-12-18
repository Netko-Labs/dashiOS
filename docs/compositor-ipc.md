# dashi-comp IPC

How the shell (TypeScript, `packages/shell/src/compositor/client.ts`) and the
compositor (Rust, `crates/dashi-comp/src/ipc/`) talk. Both sides and this doc
change in the same commit, and a test holds them to it (H9): `cargo test`
writes one request, reply and event per method from the Rust types to
`test/fixtures/ipc/`, and the shell's `test/ipc-contract.test.ts` parses
each with its shapes (`src/compositor/`) and checks that the compositor's
table, this doc's tables and the shell's methods name the same methods, each
with the same "Who", and the same events.

Recovered from the 0.1.0 shell, which is the client this protocol must keep
working with; the 0.1.0 compositor side (`comp/src/ipc/requests.rs`) was lost.
Request parameter shapes marked *see* are defined by the TypeScript that sends
them until the compositor side pins them down here.

## Transport

- Unix socket `$XDG_RUNTIME_DIR/dashi-comp.sock`, owned by the session user,
  mode 0600. `DASHI_COMP_SOCKET` puts it elsewhere (a nested or test
  compositor beside the session's); the compositor exports it to its `-c`
  client, and the shell connects to it when set. A socket that still answers
  is never taken over.
- Newline-delimited JSON, UTF-8, one message per line.
- Request: `{"id": <int>, "method": "<name>", "params": {...}}`.
- Reply, exactly one per request: `{"id": <int>, "result": <any>}` or
  `{"id": <int>, "error": "<message>"}`. Unknown methods and invalid params
  get an `error`, never a dropped connection.
- Each method's params and reply are one Rust type each (serde, beside the
  method in `ipc/methods/` or the module whose they are; the shared ones in
  `ipc/protocol/`), and every event a variant of `protocol::Event`. Params
  are read strictly: a field the method does not name is refused (``unknown
  field `x` ``), and so is a number out of its range (a window id is a
  positive whole number; a finger count, a pid, a Space's index, a
  millisecond count each have theirs), never wrapped or truncated. A refusal
  names the path to what was wrong (`` `rules[3].when`: … ``). A reply may come after replies
  to later requests: `capture` answers once its file is written, which runs
  off the compositor's event loop. Correlate by `id`.
- A client that falls 8 MiB behind on reading is dropped: its socket is shut
  down (it reads the end of the stream, or a reset) and nothing it sent after
  is run.
- The shell (`Compositor.request`) gives a request 10 s for its reply
  (`REQUEST_TIMEOUT_MS`, or the caller's own) and then rejects it with
  `dashi-comp: no reply to <method>`; once the socket closes, what waits is
  rejected and every later request is refused at once. `session()` is the one
  reader of the lock state at start (`locked`); the `lock` event follows it.
- Event, unsolicited, only after `subscribe`: `{"event": "<name>", ...}`.
- Window ids are positive integers, never reused within a session.
- A `Window` also says `sheetOf: int|null`, the window it is a sheet of (`attach`).
- Coordinates are global logical pixels unless a field says otherwise.

## Who may ask

The socket is the user's, but not every program the user runs is the shell.
Each method below says who may ask it (`ipc/table.rs` holds the same list;
`cargo test` fails when the two differ):

- **shell**: only the shell's own processes: the session client (`-c`, the
  supervisor) and its process group, and the sessions it started (each
  service it runs is `setsid`: the shell, and what the shell runs without a
  session of its own). An app the shell launches has a session of its own and
  is not the shell. The peer is told once, when it connects, by its
  `SO_PEERCRED` pid held by a pidfd while `/proc` is read (a pid reused under
  it can't pass).
- **granted**: the shell, and a process (or one under it) the shell named for
  that method with `ipc-clients`.
- **anyone**: any connection.

Anyone else gets `"<method> is only for the shell"` (or `"… and what it
grants it to"`), before its params are read and with nothing changed; an
unknown method gets `"unknown method: <name>"`. With `--open-ipc` (tests, a
shell started by hand without `-c`) every connection is the shell's; without
`-c` and without it, nobody is. `vm/vm ipc` (an ssh login, not under the
session) gets the `anyone` methods.

## Requests

### Session and windows

| Method | Who | Params | Result |
| --- | --- | --- | --- |
| `subscribe` | shell | `{}` | `{}`; events start flowing to this connection |
| `session` | anyone | `{}` | `{waylandDisplay, display: string\|null, xwayland: "off"\|"starting"\|"ready"\|"failed", pointer: {x,y}\|null, locked: bool, hiddenLayers: bool}`. Only when `hiddenLayers` is true can the shell create an initially hidden layer with `hidden:dashi.*` |
| `windows` | granted | `{}` | `{windows: Window[]}`, front to back: the windows that show, most recently given the keyboard first, then the minimized, then the hidden (each latest first) |
| `focus` | granted | `{window, stay?: bool}` | `{}`; raises, unminimizes, unhides, switches to its Space. With `stay`, a window on a Space that does not show is raised there (it waits in front, back from minimized or hidden) and nothing else changes: the Space that shows and the keyboard stay as they are (an agent at work on another Space, `src/agents/desktop/elsewhere.ts`); on the Space that shows `stay` changes nothing. While locked it is raised but not given the keyboard, which stays on the lock screen; the unlock gives it to the window in front (*see* "While locked" below) |
| `close` | granted | `{window}` | `{}`; asks the client to close |
| `minimize` | granted | `{window}` | `{}` |
| `hide` | granted | `{window}` | `{}` |
| `suspend` | shell | `{window, on: bool}` | `{}`; tells the app whether anyone can see its window: xdg_toplevel's `suspended` state (apps on xdg-shell 6 and later; older ones are not told), an X11 app's `_NET_WM_STATE_HIDDEN`. Only a change is sent on to the app. The shell decides: it suspends the windows that are off screen (minimized, hidden, or on a Space that is not shown) and lifts it when they show (`src/suspend.ts`); Metal apps hear it as the `visibility` event and stop polling (Activity Monitor). The compositor never suspends a window itself, except that an X11 window it minimizes is marked hidden as before |
| `frame` | granted | `{window, x, y, width, height, maximized?: bool, tiled?: bool}` | `{}`; `maximized` tells the app it is maximized (xdg `Maximized`, X11 `_NET_WM_STATE_MAXIMIZED_*`; the shell's Fill), and its absence that it is not. `tiled` says the shell made it a tile: it casts the `window-style` `tiled` shadow until another `frame` without it, Fill, full screen, or the person moves or resizes it (the app is not told). The frame a window had before a tile or Fill is the shell's to remember (`src/arrange/arrange.ts`). Ending maximized (a `frame` without it after one with it) sends the app two configures, so an app that answers the first with the size it had before it was maximized (GPUI does) takes this one at the second. A window held in a move grab is held at the new frame from the next motion on, for the pointer where the press was (what the shell sends on `window-grab`). A window off screen (minimized, hidden, or on a Space that is not shown) takes the frame where it waits: it comes back there |
| `place` | shell | `{window, x, y, space?, rise?}` | `{}`; answers `window-placing`. With `space` (not the one that shows) the window waits there, off screen and without the keyboard, until that Space shows; *see* `src/arrange/arrange.ts`, `src/spaces/fullscreen.ts`. An unknown Space is an error. With `rise` (a rect, global logical: its app's Dock tile, M2) a window placed on the Space that shows rises out of it to its frame as it is drawn, in 300 ms on a back-out curve (about 1.5 % past, then settled), its corners the tile's squircle (22.5 % of its side) relaxing into the window's; not under Reduce Motion (`wm/motion.rs`) |
| `fullscreen` | granted | `{window, on: bool}` | `{}`; a window on a Space that is not shown goes full screen there (on the screen its frame is mostly on) and shows so when that Space does; out of full screen off screen (another Space, minimized, hidden), it waits at the frame it had before. A minimized window cannot enter full screen |
| `send-keys` | shell | `{window, chord: "ctrl+shift+z"}` | `{}`; delivers the chord to that window. Refused while locked ("the screen is locked"), before the window is touched |
| `type-text` | shell | `{window, text, erase?, breaks?}`, at most 8192 characters; `erase`: that many BackSpaces before the text (at most 8192); `breaks`: the chord a line break is typed as in place of Return (`shift+Return`, `ctrl+j`) | `{}` once `text` is typed into `window` (dictation). The layout may have no key for a character (ñ, é, 日), so the keyboard is given a keymap made for the text for a moment, one key for each character in it; the keys are pressed and the person's layout is put back, all in one turn, and the client reads the three in order as it would a change of layout. A line break is Return (or the `breaks` chord, its modifier held in the made keymap) and a tab is Tab; other control characters are left out. The clipboard is not touched. `erase` is for what the shell itself typed and takes back (dictation's Undo: the shell checks the field first); it and `breaks` ride with the text because only so do they reach the window in order: these keys go straight to the window's client, while a `send-keys` chord goes through the person's input method and arrives after them. Refused, with nothing typed and in a word the shell acts on: `the screen is locked`; `left-window` (`window` no longer has the keyboard); `x11` (an X11 window: its keymap changes too slowly to trust, the shell pastes instead); `keys-down` (the person holds a key, whose release would land in the wrong keymap: ask again in a moment); `nothing to type` |
| `animation-target` | shell | `{targets: [{window, rect: Frame\|null}]}` | `{}`; where minimize shrinks to |
| `layer-visibility` | shell | `{namespace, visible}` | `{}` or an error. Hide a shell surface (`dashi.*`, up to 64 bytes, top or overlay layer, no reserved zone) or show it again on its output. Hidden layers receive frame callbacks but take no input and appear in no picture. Show needs a new buffer since hiding and the same live output. It repeats the layer’s entrance and follows the usual exclusive keyboard and lock rules. Destroying a layer forgets it. With `session.hiddenLayers`, a shell client can prefix a new surface’s layer-shell namespace with `hidden:` to unmap it on its initial configure, before its first buffer or keyboard focus. Use the unprefixed name thereafter. |
| `layer-motion` | shell | `{namespace, ms: 0 to 300, scale?: 0.5 to 1}` | `{}`, or an error; from now on a layer surface opened with that namespace fades in from `scale` of its size (about its top middle) over `ms`, ease-out cubic, counted from the first frame it draws (the shell's launcher: `dashi.launcher`, 160 ms from 0.96). `ms` 0 stops it for the namespace. Instant with `chrome {reduceMotion}`. Closing is not animated |
| `window-for-handle` | granted | `{handle}`: a portal's parent window, `wayland:<xdg-foreign handle>` or `x11:<X window id, hex>` | `{window: int\|null}`; null for a handle that names no window (unknown, revoked, or a window gone) |
| `attach` | shell | `{window, parent: int\|null, top?: int}` | `{}`; `window` becomes a sheet of `parent` (null: an ordinary window again): no title bar, centred under the parent's title bar (or `top` points, 0 to 512, below the top of the parent's frame: for a parent that draws its own title bar and toolbar, whose height only the shell can guess), moved only as far as it takes to stay inside the usable area of the parent's screen (a sheet taller than the room below a small parent rises over it), and kept there, above it, on its Space, off screen with it; the keyboard goes to the sheet when the parent would get it, and a press inside the parent only brings the sheet forward. A window not yet placed is placed there (an answer to `window-placing`). A sheet whose parent closes becomes an ordinary window. Refused for a parent that is itself a sheet.; *see* `src/portal-host/sheets.ts` |

`Window` is `{id, appId, title, pid: int|null, focused, state:
"normal"|"minimized"|"hidden", frame: Frame|null, away: Frame|null, parked: Frame|null, configuring: {width, height}|null, minSize: {width, height}|null, titleBar: int,
attention?: true, x11?: true, fullscreen?: true, space?: int, icon?: {name:
string|null, path: string|null}, toplevel?: string, sheetOf?: int, parent?: int}`;
`away` is the frame a window has where it waits on a Space that does not show
(`frame` is null then; null on screen, minimized or hidden); `parked` is the
frame a minimized or hidden window comes back at (null otherwise): the shell
moves it with `frame` when its screen goes, moves or changes size (`src/arrange/lib/screens-gone.ts`).
`parent` is the window it is a dialog of (its xdg parent, or the X11 window
it is transient for), absent for a window of its own; `toplevel` is the
window's ext-foreign-toplevel-list identifier (what a screen-share picker
answers with; absent until the list has it); `icon` is what the app gave
(xdg-toplevel-icon): a theme icon name and/or a PNG the compositor saved under
`$XDG_RUNTIME_DIR/dashi-comp-icons/`; `configuring` is the outer size an
xdg app was last asked to take (`frame`, full screen, a resize) while it has
not yet acked and committed that configure (until then `frame` has the old
size; the position is already the new one), null once it has and for X11
windows; `minSize` is the smallest outer frame (title bar included) the app
allows (xdg `set_min_size`, X11's `WM_NORMAL_HINTS`), null when it sets none:
a person's resize stops there, and the shell keeps the frames it asks for at
least that big (`src/arrange/arrange.ts`, `keepLeast`); an X11 window's `pid` is its own
(`_NET_WM_PID`); `Frame` is
`{x, y, width, height}` (outer frame, title bar included).

### Screens

| Method | Who | Params | Result |
| --- | --- | --- | --- |
| `outputs` | anyone | `{}` | the screens and their usable areas; *see* `src/displays.ts`, `src/active-screen.ts`; each has `vrr: {supported, active, mode: "off"\|"on"\|"fullscreen"}`; `mirrorOf: name\|null`: the screen it shows (`mirror`), when it shows another's picture: then it is `enabled` and `lit` with no `frame` or `usable` |
| `mirror` | shell | `{output, source: name\|null}` | `{}`; `output` shows `source`'s picture (windows, layers, wallpaper, pointer) scaled to fit, centered, black bars where the shapes differ; `null` gives it its own desktop again, where it was. While it mirrors it is out of the space (no window, layer surface or pointer is on it; the shell moves its windows as for a screen unplugged) but stays lit at its mode. Errors: an unknown or off screen, a screen mirroring itself, a `source` that mirrors or is gone, an `output` that another mirrors. Mirroring ends by itself when the source goes away, and when `outputs-config` turns the screen on or off or moves it. `outputs-changed` each time. Which screen mirrors which is the shell's (`src/display-config/mirror.ts`) |
| `output` | granted | `{name, scale}` | `{}` |
| `xwayland-scale` | shell | `{scale}`, 1 to 4 | `{}`; X11 pixels per logical pixel (Xwayland's client scale, kept across its restarts). Above 1, X11 apps see the screens that much bigger and draw sharp if they size themselves from `Xft.dpi`, which the shell sets |
| `cursor-size` | shell | `{size}`, a whole number of points from 16 to 128 | `{}`; the pointer dashi-comp draws (named shapes, its own arrows), that size on every screen at every scale; starts at `XCURSOR_SIZE` or 24. The shell sends Settings → Appearance → Pointer size |
| `input-region` | shell | `{namespace, rects}`: a shell layer namespace (`dashi.*`) and up to 32 `{x, y, width, height}` in surface coordinates, or `rects: null` for the whole surface | `{}`; that namespace's layer surfaces take the pointer only inside the rects (their popups anywhere); elsewhere it reaches what is under them. The Dock sends its panel, so clicks beside it reach the windows |
| `outputs-config` | granted | a full arrangement; *see* `toWire` in `src/display-config/plan.ts`; an entry may set `vrr: "off"\|"on"\|"fullscreen"` (only while a window is full screen there) | `{}`; the shell reverts on its own timer if not kept |
| `power` | shell | `{on: bool, reset?: bool, output?: name}` | `{}`; screens on/off (DPMS). A dark screen still sends its clients frame callbacks, once a second and at its refresh for a few seconds after `agent-input`, so windows keep drawing for an agent while the person is away. With `output`, just that screen, held so: lighting every screen (waking from idle) and Displays leave a held-dark screen dark until `{on: true, output}`; an unknown name is an error. The shell holds the built-in screen dark at brightness 0 (`src/system/lib/screen-dark.ts`) |
| `gamma` | shell | `{red, green, blue, output?}` with each channel clamped to 0.1–1 | `{}` or an error for an unknown output or unsupported local ramp |
| `gpus` | anyone | `{}` | `{gpus: [{card, open, draws, kept, screens: string[], buffers, answering}]}`, by card name (`card0`); empty outside a seat of dashi-comp's own (nested, headless). The GPU that `draws` is always `open`; any other is open only while a screen is connected to it (`screens`), client buffers only it can read are alive (`buffers`, a game on the graphics card handing over buffers the drawing GPU cannot read), or the shell keeps it (`kept`), and is let go 10 s after the last of those ends (its renderer, EGL display, GBM device and DRM fd closed), so its driver can suspend it. At start (and when one is added) a GPU is opened only if it draws, is kept, or a connector's sysfs `status` says `connected` (or `unknown`: opening it probes). Every opening of a GPU that does not draw is probed first, off the event loop (a thread opens its node); `answering` is false while a probe has gone 3 s without an answer (the card may have fallen off the bus): it is left alone until the probe returns. A probe refused (cardwire blocks the card) leaves it asleep, and with a screen connected it is tried again after 2 s, doubling to a minute; `gpus-changed` says so. Asleep, a hotplug uevent on it with a connector saying `connected` opens it again (and one without opens it to look, unless it went to sleep in the last 30 s); so does a client buffer no open GPU can read (not again for 30 s after one no GPU could; the client's import is answered once the woken GPUs are open or have failed). A GPU udev removes while open is let go off the event loop (its screens removed, its device closed on a thread of its own). `gpus-changed` when one opens or goes to sleep |
| `gpu-keep` | shell | `{card, on: bool}` | `{}`, or an error for no GPU of that name; `on`: hold that GPU open even with nothing on it (warm for a game: no wait to open it when a screen or a game comes), opening it now if asleep; `off`: it goes to sleep 10 s later if nothing else holds it. Kept by card name until `off` or dashi-comp exits, across the card being removed and added again (a graphics mode switch). Nothing sends it yet: when to keep the card warm is the shell's |
| `frame-stats` | anyone | `{}` | `{screens: [{output, drawnBy, shownBy, path, refreshMhz, vrr, seconds, frames, late, missedVblanks, idle, failed, waited, composeMs, commitMs, gpuMs, flipMs, startMs}]}`, by output name; empty outside a seat of dashi-comp's own (nested, headless). What each screen's frames cost over its last whole 10 s window (the one under way until one ends; windows roll as frames come). `drawnBy` is the card that composes its frames and `shownBy` the card it is connected to; `path` how a frame gets from one to the other: `one-gpu` (the same card), `gpu-copy` (composed into a LINEAR buffer both read, copied by the showing card), `cpu-copy` (read back to memory and uploaded, each frame), `unknown` (another card shows it and smithay set the way up before this screen came). `frames` were queued; `late` of them were shown a vblank or more after the one they were aimed at, missing `missedVblanks` in all (none while `vrr` is on); `idle` turns had nothing new; `failed` frames failed to draw or were refused; `waited` frames' commits could not carry the GPUs' fence, so the event loop waited for it. Each `…Ms` is `{mean, max}` in milliseconds: `composeMs` drawing on the event loop (a copy to another card included), `commitMs` the atomic commit, `gpuMs` from starting to draw to the GPUs' fence signalling (null unless frames are reported: while a card that does not draw shows a screen, or with `DASHI_FRAME_STATS=1`), `flipMs` from queueing to the vblank that showed it. `startMs` is when after a vblank the screen starts drawing now: 0.6 of a frame, earlier after late frames (decisions.md D511). While frames are reported, dashi.log has a `frames` line per screen every 10 s with the same numbers |
| `wallpaper` | shell | a `WallpaperRequest` (*see* `src/wallpaper/catalog.ts`): `{path, mode, dim?}` shows a picture (`dim` 0 to 0.9 takes that share of its light away as it decodes: the shell's photo by night is 0.2), `{video, mode}` plays a video, looped and muted; or `{paused: bool}`. Pause persists across changes. A video loaded while paused displays its first frame. Until the first, nothing is drawn behind the windows but true black (Dashi's gradient and the live shaders left with Mochi, decisions.md D847) | `{}`, or an error if the file is refused; `wallpaper` event when the first frame is ready or loading fails |

The optional `gammaSupported: true` in an `outputs` entry means this
connection accepted a gamma ramp. Without `output`, `gamma` sets the global
tint used by Night Shift. Naming an output sets a separate tint on that
connection. Each channel's two factors multiply. Sending three ones removes
just the named tint or just the global tint, respectively. Local tints
survive a wake or mode switch and are forgotten at disconnect.

The shell restores a supported built-in display's software brightness from
`settings.json` under `displays.<connector>.softwareBrightness` (25–100
percent). At 100% the override is removed. Hardware brightness, Night Shift
and external monitors have independent controls.

### Shell chrome and input claims

| Method | Who | Params | Result |
| --- | --- | --- | --- |
| `chrome` | shell | title bar style, `{dark?, radius?, reduceMotion?, row?}`: Dark Mode for the title bars and lights, the corners (0 to 32), Reduce Motion, and `row`, how high a unified window's toolbar is (38 to 76, each kept within; Text size grows it, @dashi/ui's `toolbarHeight`, decisions.md D1165): its lights are centred in it, and dashi-chrome-v1's `controls` reports their area that high, again to every unified window when it changes; *see* `src/appearance/chrome.ts` | `{}` |
| `window-style` | shell | the depth between windows, the whole look each time; *see* `windowStyle`, `src/appearance/window-style.ts`: `{shadow?: {focused?, other?, tiled?, filled?, sheet?}, edge?: Line & {filled?: bool}, ring?: Line & {on?: bool}, fade?: ms}`, each shadow a list of up to two `{x?, y?, blur?, spread?, alpha?}` (logical pixels as CSS `box-shadow` has them, offsets and spread −128 to 128, blur 0 to 128 for a Gaussian of sigma blur/2; black at `alpha` 0 to 1; the first drawn over the second), a `Line` `{color: "#rrggbb[aa]", width: 0 to 8}`, `fade` 0 to 1000 | `{}`, or an error (nothing changes). Until the first, windows have none. A window casts `focused` while it or its sheet has the keyboard, else `other`, cross-faded over `fade` ms (instant with `chrome {reduceMotion}`); `tiled` while it is a tile (`frame {tiled}`), `filled` while it is filled (`frame {maximized}`, until another `frame` or the person resizes it); `sheet` while attached (`attach`). The shadow is cut out where the window is (a rounded corner shows what is behind) and stays on the screen under the window's middle. `edge` is drawn just inside every frame, following its rounded corners (a filled window's too unless `edge.filled` is false); `ring` just outside the focused window's frame, in place of its edge (fading with the shadows), never on a sheet, and not in the overview. A full screen window, and a client whose surfaces reach past its geometry (it draws its own shadow), get none; neither do popups, layer surfaces, or a capture of one window. Overview windows and flights to the Dock get the shadow and edge at their scale |
| `window-rings` | shell | `{rings: [{window, color: "#rrggbb[aa]", width}]}`, at most 16, the whole list each time (`[]`: none); `width` 0.5 to 8 points | `{}`, or an error (nothing changes); each window named wears a ring of that colour just outside its frame, whatever has the keyboard, in place of the focus ring (`window-style`'s, which it outranks) and beside its edge; not on a sheet. The shell rings the window an agent handed to the person and waits on, in attention's pink, until Done (design.html "Your turn"; `src/agent-sheets/lib/turns.ts`); a window that goes loses its ring |
| `glass` | shell | `{namespace, panes: [{rect?: {x, y, width, height}, radius, level?: "thin"|"regular"|"thick"|"paper"|"veil", blur?, saturation?, tint?: "#rrggbb[aa]", noise?, xray?: bool, brightness?, floor?: {ink: "#rrggbb", ratio}}]}` (at most 8): the shell's own panes (decisions.md D710 to D719, D730 to D749). A pane with a `level` takes its look from `glass-style` (its numbers are then ignored), and is drawn as the style's mode draws it; one without names its own look (the spike's way) and needs `blur`. `namespace` is one of the shell's layer surfaces (`dashi.*`); each pane is a part of it (surface coordinates, logical pixels; no `rect` is the whole surface) behind which dashi-comp blurs what is drawn: `radius` 0 to 128 rounds its corners, `blur` 0 to 128 is about CSS's `backdrop-filter: blur()` (a dual-filter blur, not an exact Gaussian), `saturation` 0 to 3 (1, none, by default) lifts the colours behind, `tint` is laid over them, and `noise` 0 to 1 adds a grain of that much of a step; with `xray` only the wallpaper shows through (no windows), blurred once and kept while it is still; `brightness` 0 to 3 (1 by default) scales the blurred colours; with `floor` the tint is raised (never lowered), pixel by pixel, until words of colour `ink` keep `ratio` (1 to 21) over what is behind (the contrast floor the glass directions ask for). The whole list each time, back to front (a later pane is drawn over an earlier one, as a surface's `dashi_glass_v1` panes are); `[]` clears it | `{frosted}`: false when this compositor does not frost (also in `glass-style`'s reply) (nested, headless, or a GPU whose shaders did not compile), so the shell keeps its glass opaque; or an error (nothing changes). What is behind a pane is drawn again at half size and blurred only when it changed; the pane is drawn under its surface, which shows through its own translucent fill. Whether there is glass (Reduce Transparency, battery saver, a screen shared) is the shell's to decide (`glass-style`'s `mode`). Its first pane's backdrop tone comes back as `glass-tone`. `DASHI_GLASS_STATS=1` puts a `glass` line in dashi.log every 10 s per screen: frames with glass, panes frosted, those blurred again, and the time it took on the event loop and on the GPU |
| `glass-style` | shell | `{mode: "frosted"\|"xray"\|"solid", levels: {thin, regular, thick, paper, veil: {blur, saturation, tint: "#rrggbbaa", solid?: "#rrggbb", reach?}}, grain, rim: {width, top, middle, bottom: "#rrggbbaa"}, hairline: {width, color: "#rrggbbaa"}, floor?: {ink: "#rrggbb", ratio}, floors?: [{namespace, ink: "#rrggbb", ratio}], depth, apps}`: how each material level looks in the mode the shell is in, from `@dashi/ui`'s `theme/glass.ts` (sent again when the mode, Reduce Transparency or battery saver change, and while the lock is up, when thin, regular and paper are the lock's own: `GLASS.locked`, decisions.md D982). `blur` 0 to 128 points, `saturation` 0 to 3, `tint` the level's tint at its least α (the floor raises it, never lowers it, until words of `floor.ink` keep `floor.ratio` over the backdrop, the grain at its worst), `solid` the level's solid twin (none: not drawn where glass is solid); `reach` 0 to 512 points, how far round each pixel the floor looks for the hardest ground (none: the pixel's own; the veil's, so its backdrop's light and shade show through); `floors` (at most 16) are the shell's layer surfaces that name their own floor, by `namespace` (`dashi.*`): their panes keep words of that `ink` at that `ratio` in place of `floor`, because what they show asks more of the glass than the plain floor (a tile's words on its fill, a red menu row by night; `@dashi/ui`'s `floorFor`, decisions.md D1003); the others keep `floor`; `grain` 0 to 1; the rim is drawn `width` points inside each pane's edge from `top` through `middle` to `bottom` (Dashi's shell sends none, 0 wide and clear: decisions.md D1380), the hairline `width` points outside it. `mode`: `frosted`; `xray` sees only the wallpaper, blurred once and kept (battery saver); `solid` draws each level's twin with its rim and hairline (Reduce Transparency). A pane under more than `depth` (1 to 8) layers of glass is drawn as its twin (GL-2). `apps` is the level whose blur and saturation an app's bare blur region gets (no tint, rim or floor: the app tints itself). Until it is sent no client's glass is drawn: `dashi_glass_v1` says `drawing(none)` and `ext_background_effect_manager_v1` `capabilities(0)` (crates/dashi-comp/protocols/PROTOCOL.md); each hears again when that changes | `{frosted}`, as `glass`'s; or an error (nothing changes) |
| `glass-clients` | shell | `{others: bool, deny: string[]}`: who gets glass from the protocols (ext-background-effect-v1, dashi_glass_v1). The shell's own processes always; other apps when `others`, unless their program is in `deny` (absolute paths). Until it is sent, every app does (decisions.md D731). A client that loses it hears `capabilities(0)` / `drawing(none)` and its glass is not drawn | `{}` |
| `keymap` | shell | the bindings; *see* `src/keymap/keymap.ts` (`KEYMAP`), plus `afterTap?: Rule[]` and `locked?: Rule[]` | `{}`; matching chords become `binding` events. `afterTap` is a second list of rules the compositor switches to by itself the moment ❖ is tapped (before the `super {phase: "tap"}` event goes out), once, until the next `keymap`: the shell's launcher takes the keys typed after a tap from that instant (`src/launcher/type-ahead.ts`). Without it a tap changes no rules. A `bind` rule with `armsAfterTap: true` switches to them too, right after its `binding` event goes out (❖Space opens the launcher as a tap does), so keys queued behind it while the compositor was busy are typed ahead, not sent to the focused window; `armsAfterTap` on any other rule is an error. `locked` is the only list matched while the screen is locked, its `send`, `tap` and `swallow` going to the lock screen (`LOCKED_RULES`: ❖A ❖C ❖X ❖V ❖Z as Ctrl chords, every other ❖ chord swallowed); a key none matches reaches the lock screen as it is. A locked rule that binds or names an `app` is an error (nothing changes) |
| `held-keys` | shell | `{keys: [{name, code, bare?: bool, alone?: bool, super?: bool, tapMs?}]}`, at most 16: the whole list each time (`[]` holds none); `name` is 1 to 32 of a–z, 0–9 and `-`, `code` the key's evdev code (1 to 767; `KEY_RIGHTMETA` is 126, `KEY_F23` 193, `KEY_ESC` 1), each code once | `{}`, or an error (nothing changes). A listed key is the shell's while it is listed: it never reaches a client, is no modifier, opens nothing (the right ❖ listed is no ❖: no `super` event, no chord), and the shell hears it go down and come up as `held-key` events. With `bare` it is taken only while no modifier (⇧ ⌃ ⌥ ❖) is held (Esc, but not ⌃❖Esc). Named by its code, the key is the same whatever the layout calls it; a Copilot key that sends ⇧❖F23 is taken at its F23 (the ❖ it holds then is no tap). Only the person's own keys count, never an agent's (`agent-input`). While locked no key is taken; a key that went down before comes up as usual, and so does one taken out of the list while down. A key is one of `bare`, `alone` and `super` at most. With `alone` it is heard, not taken (the right ⌥ for dictation): it still reaches the app as the modifier it is, only while no other modifier is held, and the moment another key goes down under it the shell hears `held-key {down: false, chord: true}` (it was a modifier after all; a click counts too) and nothing more for that press. With `super` it is taken only while ❖ is held with no other modifier (❖Space, code 57), which makes the ❖ press a chord, and it comes up for the shell when it or ❖ does, whichever is first; another key under it is a `chord` too. With `tapMs` (1 to 2000) the event of its coming up says whether it was a tap (`tap`: up within that long, with no other key), and a tap switches to the keymap's `afterTap` rules at once, as a tap of ❖ does. What holding a key means is the shell's (`src/voice/`: Dashi's talk key, Esc while it speaks; `src/dictation/`: the Dashi key and the dictation key) |
| `bars` | shell | the top-edge band for fullscreen menu bars; *see* `src/fullscreen.ts` | `{}`; `bars-edge` events |
| `edges` | shell | `{bottom: band, output?}` | the claim's answer; *see* `parseClaimAnswer`, `src/dock/lib/edges.ts`; `edge` events |
| `layout` | shell | `{zones: [{area, frame, label?, keys?}], dwellMs, preview?: {level, radius, inset, ghost?: {veil, rim}}}`: drag-to-tile zones, each with its name and keys (at most 64 characters each); *see* `dragZones`, `src/arrange/arrange.ts`, `TILE_WORDS` | `{}`, or an error when a colour is not `#rrggbb` or `#rrggbbaa`; resting `dwellMs` in an `area` while dragging a window shows `frame`, drawn as `preview` says (a pane of the material `level`, `radius` round, `inset` in from `frame`, WI-10; without it, or where glass can't be drawn, a plain white wash). With `ghost` (M1) the pane holds the dragged window's own live picture, covering it from its top left (grown at most 1.25), under `veil`, ringed 2.5 in `rim`, grown out of the window's frame in 120 ms (at once with Reduce Motion), and at its foot a chip: a small map of the screen's zones with this one filled in `rim`, the zone's `label` and its `keys` (`render/scene/ghost.rs`). Letting go there is a `window-drop` (the compositor frames nothing itself) |
| `gestures` | shell | `{swipe: number[]}`: finger counts the shell claims | `{}`; `gesture` events (none while locked: every swipe goes to the lock screen) |
| `idle` | shell | `{timeouts: number[]}` (seconds) | `{}`; `idle` / `active` events |
| `keyboard` | shell | `{layout?, variant?, options?, repeatRate?, repeatDelay?}`: xkb name lists ("" is the system's own: `DASHI_XKB_*`, else localed's `00-keyboard.conf`), repeat in characters a second and ms; *see* `keyboardRequest`, `src/settings/settings.ts` | `{}`, or an error (nothing changes) when the layout does not compile |
| `input` | shell | `{touchpad?: {tap?, naturalScroll?, accelSpeed?, disableWhileTyping?, clickMethod?, scrollSpeed?, off?, offWithMouse?}, mouse?: {naturalScroll?, accelSpeed?, accelProfile?, scrollSpeed?, smoothing?}}`; a key left out is the device's default (`mouse.smoothing`, the compositor's own: on unless false); *see* `src/settings/settings.ts` | `{}`; devices plugged in later get them too. `touchpad.off` stops a touchpad sending events (libinput's send-events `disabled`: the laptop's trackpad key, Settings › Trackpad); `touchpad.offWithMouse` stops it while a mouse is connected: libinput's own `disabled-on-external-mouse` on a laptop's built-in touchpad, and for a touchpad without that mode (one on USB or Bluetooth) dashi-comp turns it off and on itself as mice come and go, by libinput's rule for a mouse (`pointers`); libinput's mode is set again whenever a device comes or goes, so a mouse plugged in later counts. `mouse.smoothing` false draws the pointer where its last report put it; on, a pointer that reports slowly (a mouse or a trackpad) is drawn evenly, up to one report gap and 10 ms late (compositor.md, "An even pointer"), live from the next frame |
| `pointers` | anyone | `{}` | `{touchpad: bool, mouse: bool}`: whether a touchpad (a pointer that can tap) and a mouse (a pointer udev calls a mouse, on USB or Bluetooth, that is not a touchpad: a trackpoint is not one) are connected; both false outside a seat of dashi-comp's own (nested, headless). The `pointers` event says so again when one comes or goes. libinput hands over the devices it found at start with the first input from any of them, so until then the answer is both false and the event follows |

### Spaces and overview

| Method | Who | Params | Result |
| --- | --- | --- | --- |
| `spaces` | shell | `{count?, follow?, quiet?: [space]}` | `{count, current, rows}`; *see* `parseSpaces`, `src/agents/desktop/spaces.ts`. Every Space has a screen (an output's name) or none: the Spaces with none are the one row every screen shows (an older shell's only row, and the only kind there is until `space-layout` gives a Space a screen); the Spaces of a screen are its own row, which switches alone (decisions.md D1640). `rows` (new in 0.20: a shell that reads `count` and `current` alone works as before) is `[{screen: name\|null, spaces: [space], current}]`, in the order of their first Space, each with the Space it shows; `current` is what the screen the pointer is on shows. A screen that goes (unplugged, mirroring, off) lends its row to the first screen left until it comes back, its Spaces together (its windows wait on them; the shell moves windows between screens, D533), and one back on another connector (the same make, model and serial) takes its row again (D1644). `count` (1 to 64, every row's together) sets how many there are, new ones on the last Space's row, and `follow` whether activating a window on another Space switches there. `quiet` (the whole list each time; `[]` clears it) names the Spaces where a window's own activation (xdg-activation, an X11 `_NET_ACTIVE_WINDOW`) switches nothing while that Space does not show: the window wants attention instead. The shell names the Spaces agents work in (`src/agents/desktop/elsewhere.ts`), so an app there that raises itself never moves the person's screen; it sends the list again after every `space` event, since indices move. The shell's own `focus` still switches |
| `space-add` | shell | `{at?, screen?}` | `{count, current, rows, space}`: a new Space at the end, or at index `at` (0 to `count`), on `screen`'s row (none: the row of the Space before it): the Spaces from there move up one, their windows with them (`window-space` for each), and so do what shows and a slide under way; *see* `src/spaces/lib/controller.ts` (a full-screen window's own Desktop goes in beside the one it came from, `src/spaces/fullscreen.ts`). A screen's first Space shows there. Refused at 64 Spaces |
| `space-layout` | shell | `{spaces: [{from: [space], screen: name\|null}]}`, 1 to 64 | `{count, current, rows}`: every Space laid out again at once, in order, each on `screen`'s row (null: the shared row) and taking the windows of the old Spaces in `from` (every old Space in one `from` at least; a window of an old Space several take goes to the one on the screen its middle is on, else the first). What showed shows in its new place (the shared row split: on every screen; rows joined: the pointer's screen's); `window-space` for each window whose index changed, then `space`. The shell's "Each screen has its own Desktops" splits and joins with it (`src/spaces/lib/layout.ts`, D1641) |
| `space-remove` | shell | `{space}` | `{count, current, rows}`; its windows go to the Space on its left in its row (the first's to the second), later Spaces move down one; refused for a row's last Space |
| `space-switch` | granted | `{space, progress?, carry?: window}` | `{count, current, rows}`; `space`'s row switches, the others stay as they are (each screen's own, D1640), and only that row's screens look again for it (a slide on one screen wakes no other, D1645). `progress` follows a swipe. A window held in a move grab (dragged by its title bar, or an app's own move) goes along: it is put on the new Space (`window-space`), stays under the pointer while the Spaces slide, and is still held after. `carry` does the same for a window on the Space that shows (an error otherwise, and with `progress`): it stays where it is on screen while the Spaces slide under it, is put on the new Space as the slide ends, and has the keyboard there (the shell's full-screen Desktops, `src/spaces/fullscreen.ts`) |
| `space-move` | granted | `{window, space}` | `{}`; to a Space of another screen's row the window goes to that screen, at the same place from its top left as far as it fits. A window that crosses to another screen by any other way (dragged, tiled, placed) joins the Space showing there (`window-space`) |
| `overview` | shell | `{windows: plan}` to open (*see* `planOverview`, `src/overview/lib/plan.ts`), `{duration?}` to close | `{}`; opening is refused while locked (it would take the lock screen's presses); locking closes it |

### Live pictures

Pictures of windows the shell places, drawn by the compositor every frame
while set (no pixels from TypeScript): in front of the shell's own layer
surfaces (its panels are opaque) and behind the pointer, each cut to its
rect. Rects are global logical `{x, y, w, h}`, a positive size; at most 64
per request. Each request replaces what it set before; empty `rects` clears
it. Windows in a picture that are not on screen (another Space's, minimized,
hidden) keep getting frame callbacks, so they stay live.

| Method | Who | Params | Result |
| --- | --- | --- | --- |
| `space-previews` | shell | `{output, rects: [{space, x, y, w, h, screen?}]}` | `{}`; drawn on `output`: each Space's windows (top first, as they stand or wait on that Space) and the wallpaper, as screen `screen` (default `output`) shows them, scaled into its rect (the rect should have that screen's shape; the share picker shows every screen this way); an unknown screen or a `space` past 63 is an error. Per screen: one screen's request leaves the others' |
| `window-thumbnails` | shell | `{rects: [{window, x, y, w, h}]}` | `{}`; each window (title bar included) as large as fits its rect, never larger than it is, centered; windows that are gone are left out |
| `peek` | shell | `{window?, outline?: {level: "thin"\|"regular"\|"thick"\|"paper"\|"veil", radius: 0 to 64000}}` | `{}`; the taskbar's peek (design.html AN-5): `window` drawn alone, in front, where it is, and every other window on the screens drawn in its place (title bar included) as a pane of `outline`'s material, `radius` round in points, or not at all without `outline` or where glass can't be drawn; no `window` draws every window as it is again. A window that is gone peeks nothing; one that is not on a screen (minimized, another Space's) leaves the windows as they are. Not drawn in Mission Control, nor in a window's own capture. What is peeked at, and when, is the shell's (`src/dock/lib/taskbar-pictures.tsx`) |

### Capture and agents

| Method | Who | Params | Result |
| --- | --- | --- | --- |
| `capture` | shell | what and where to save; *see* `src/screenshots/screenshots.ts`, `src/agents/lib/run/run.ts`; `output: name` takes that whole screen (else the one under the pointer), at its own pixels (its mode, never its size in points scaled back); one that mirrors is taken as it shows, its source's picture with the bars, at its own pixels (no `mask` there: an error); `cursor: true` draws the pointer (and a drag's icon) into a screen or `rect` capture; `mask: name` blanks what `capture-mask` set for that name. A `window` on a Space that does not show is pictured where it waits (its `away` frame), and keeps hearing frame callbacks for 10 s after, as after an `agent-input` there. **A `window` an agent has just acted in** (`agent-input`, `type-text`) is pictured once it has drawn that: the request waits for the window's next commit with a new buffer, and at most until 250 ms after that input (`session/agent_fresh.rs`); a picture asked later than that, or of a window that has drawn since, is taken at once `frozen: id` takes it from that hold (`freeze`) instead of the live screen: a `rect`, a `window` as it was, whole even where another covered it (`shadow: true` with its shadow and the room round it, else its frame alone), or a screen (`output`, else the one under the pointer); no `cursor` then, and an error once the hold has ended | the capture |
| `freeze` | shell | `{without?: string[], timeoutMs?: 1000 to 300000}`: `without` names layer surfaces (namespaces, at most 32) left out of the held screens (the shell's capture card) | `{id, screens: [{name, frame, scale}], windows: [{id, frame, shadow}], bytes}`; holds every screen's picture as it shows now (no pointer) and every shown window's own picture, whole, with room round its frame for its shadow (`shadow`, global logical), top first, all as textures (`bytes` on the GPU). Until it ends each held screen shows its still, with the live pointer and overlay layer (the shell's selection) over it, so menus stay open and videos stop; a screen that moved or changed its scale shows live. One hold at a time: a new `freeze` ends the last (`thawed` `replaced`). It ends on `thaw`, after `timeoutMs` (60000 if none), when the connection that asked drops, when the screen locks, or when the screens change, each but `thaw` and the drop said in `thawed`. A `capture` without `frozen` meanwhile (an agent's) is of the live screen. An error while locked. *See* `src/screenshots/lib/held.ts`; render/frozen/, session/hold.rs |
| `thaw` | shell | `{id}` | `{}`; ends that hold (an unknown or ended one: nothing happens) |
| `frozen-pixels` | shell | `{frozen: id, x, y, size: 1 to 31}`: a global point (fractions allowed) | `{width, height, rgb: int[]}`: `size` × `size` of the held screen's own pixels round it (kept inside the screen), row by row from the top, each `0xRRGGBB`: the shell's loupe; an error off the held screens or once the hold has ended |
| `screencopy-clients` | shell | `{paths: string[]}`: executables allowed to use screencopy | `{}` |
| `applet-clients` | shell | `{applets: [{pid, layerShell: bool}]}`, up to 64: the processes that run applets (docs/applets.md), the whole list each time | `{}`; a Wayland client under one of these processes may open layer surfaces only while its `layerShell` is true (an open popover); when it turns false or the process leaves the list, that client's layer surfaces are closed. Clients under no applet are unaffected, but a client whose process is unknown (one that connected through a security-context socket) may open no layer surface, since it could be an applet's |
| `ipc-clients` | shell | `{clients: [{pid, methods: string[]}]}`, up to 64, the whole list each time; only `granted` methods (an error names one that is not, and nothing changes) | `{}`; a connection from that process, or one under it, may ask those methods ("Who may ask" above). Nothing outside the shell needs one yet |
| `agent-input` | shell | an agent's pointer/key action (*see* `src/agents/desktop/hands.ts`), or `{release: true}` | `{}`; on the agent's own seat only with `DASHI_AGENT_SEAT=1` (a second `wl_seat` takes single-seat toolkits' keyboards, GPUI's among them); otherwise, with `borrow` (the app hears one seat), a move, a click, a scroll and keys that are not the clipboard's (C, X, V or Insert with Control, Super or Shift held) into a Wayland window go straight to its client as they do off screen (below; `session/agent_direct.rs`): the seat is left alone, the window is neither raised nor given the keyboard, the agent's pointer is drawn, its pointer leaves the window when the person's own input arrives, and it is refused (the same error) while the person's own press in that window is under `borrow.idleMs` old. What only the seat can do (an X11 window, a `press` and its `release`, a click on a light, the clipboard's keys, anything while the agent holds a button or key on the seat, and `borrow {idleMs: 0}`, which asks for the seat at once) borrows the person's seat, once their own last input is `borrow.idleMs` old (3000 by default; a surface inhibiting idle and the agent's own input don't count), else the error `the person is using the desktop (free in N ms)`. Its clicks, presses and keys are noted as the agent's (`input-origin`). Its keys go to the window, never through an input method that holds the keyboard (`session/agent_keys.rs`). In a key step's `text`, a newline is the Return key and a tab is Tab; text with a character the layout has no key for is refused whole, before any key of it is pressed (`this keyboard's layout can't type 'x'; nothing was typed`). A `press` holds its button on the seat it was made on until its `release` or a `{release: true}` (an agent's drag is a `press`, `move`s and a `release`, each its own request, on the person's seat too); held on the person's seat, it is let go the moment the person's own input arrives, before that input is handled, so a drag never mixes with their hands. Refused while locked, except `{release}`. A `scroll` is so many pixels, from a continuous source (`wl_pointer.axis_source` continuous, no notches): only a continuous or a finger's scroll is in pixels, and a wheel's notch is whatever distance each client makes of it, so an agent's scroll played as a wheel went as far as the client liked (five times as far in a Metal window). The shell plays a long agent scroll as flicks of at most 120 px, a frame apart (`wheelFlicks`), never one event of thousands of pixels. A `click` on one of the window's lights (close, minimize, the square: dashi-comp's, over a unified window) is the light's, as the person's press is, whether the window is active or not. **A window on a Space that does not show** (`session/agent_away.rs`) hears the agent without anything of the person's moving: the events go straight to its client's `wl_pointer` and `wl_keyboard` on the person's seat, the seat's own pointer, keyboard focus and modifiers untouched, so `borrow` is not waited for and the agent's pointer is not drawn. Its pointer enters the surface and stays until `{release}`, an action elsewhere, or a Space switch; its keys are one request whole (the keyboard enters, the keys go with modifiers of the agent's own, it leaves; a key left `down` is let go at the request's end). When that client also has the person's pointer or keyboard (another window of the same app, on the Space that shows), theirs leaves for the request and is given back at its end, only once their own input is 400 ms old (else the same refusal as a borrow). The window hears frame callbacks for 10 s after, so it draws what was done. Not there: the clipboard (selections follow the seat's real focus), the window's lights, and X11 windows (an error: Xwayland has one focus) |

### Secrets for agents (0.4.0, `docs/secrets.md`)

| Method | Who | Params | Result |
| --- | --- | --- | --- |
| `capture-mask` | shell | `{client, windows?: int[], rects?: [{window?, x, y, width, height}], layers?: string[], pids?: int[], popups?: int[]}`, at most 256 of each | `{}`; sets (replaces) what is blanked, painted opaque, in the pictures for `client` (a name: `"agent"`): those windows with their popups and title bars, those rects (in a window's content coordinates when `window` is set, else global; a window not on screen adds nothing; a window's rect stops where a window in front of it declares an opaque region, less that window's corners, except while the overview, a slide or a flight runs), the popups (xdg_popups with their subsurfaces) of the `popups` windows, without the windows, and those shell layers by namespace. A popup blanked once stays blanked for `client` while it lives, whatever later requests say. `capture {mask: client}` applies it, and so does every screencopy or image-copy frame for a client whose pid is in `pids` (a recorder the shell started for an agent). The blanks follow a window where it is drawn: small in the overview, flying to the Dock, sliding with its Space; a `space-previews` or `window-thumbnails` picture that shows a blanked window is blanked whole. A mask with nothing in it is dropped |
| `input-origin` | shell | `{namespace}` (a shell layer) or `{window}` | `{person: ms\|null, agent: ms\|null}`: how long ago the person's own hands (libinput) and an agent (`agent-input`, even on the person's borrowed seat) last pressed a button or a key there, within the last minute. A key counts where it is given to what has the keyboard: not a modifier alone, not a key the shell holds (`held-keys`, ❖), and not a chord the keymap binds or swallows, so dictation's own key and its ⌃❖Z are not a key pressed in the window. Consent sheets count a yes only when the person's press is recent and no agent's is newer (`src/agents/person.ts`) |

### Clipboard history and snippets (0.4.0, `packages/shell/src/clipboard/`)

The compositor reports each new copy (`selection`) and never reads it: the
shell decides whether to keep it (its privacy rules) and reads it itself
over ext-data-control (`wl-paste`, one of its processes). For snippets the
compositor watches what the person types into windows for the shell's
keywords and says when one was typed (`snippet`); what was typed is never
sent, and only the tail as long as the longest keyword is held, while
keywords are set. The tail starts over on a click, a chord or a key the
keymap takes, a key that types nothing (an arrow, Return; BackSpace drops one
character), and a change of keyboard focus; keys typed into the shell's own
surfaces and keys an agent or a `send-keys` typed are not watched.

| Method | Who | Params | Result |
| --- | --- | --- | --- |
| `snippets` | shell | `{keywords: string[]}`, at most 256, each 2 to 32 characters with no spaces or control characters | `{}`, or an error (nothing changes); replaces the keywords (`[]` stops watching) |
| `snippet-erase` | shell | `{window, keyword}` | `{}` once `keyword` is deleted from `window` (BackSpace once per character, as `send-keys` taps keys); an error, and nothing typed, unless `window` has the keyboard and `keyword` is still the last thing typed there; refused while locked |

## In the 0.2.0 compositor

- **Done:** every request above, with every event; `wallpaper` also takes
  `{video, mode}`, played by the compositor. Unknown methods are answered
  with an error.
- **The shell's own Wayland protocols:** wlr-foreign-toplevel, ext- and
  wlr-data-control (clipboard without focus), ext-session-lock, the input
  method, and `capture` are for the shell's own processes only, by the same
  rule as "Who may ask" (`session/trust.rs`): an app the shell launches runs
  under it but in a session of its own, and is not the shell. A Wayland
  client is asked each time one of them looks at it, long after it connected,
  so its process is held by a pidfd from the start (`session/process.rs`):
  once that process is gone the client is nobody's, whoever has its pid now;
  screencopy, ext-image-copy-capture (screens, and windows named through
  ext-foreign-toplevel-list) also for the executables in
  `screencopy-clients`. None of them exist in greeter mode.
- **Xwayland:** `session.display` is set from the start (the X socket listens
  before the server is ready); `session-changed` follows when it is ready or
  fails.

## While locked

From the shell's ext-session-lock `lock` (the `lock {locked: true}` event)
to its unlock, the keyboard is the lock screen's, and the compositor holds
it there whatever the shell or a client asks: every change of keyboard focus
goes through one guard (`session/lock.rs`), and every key is checked against
it again before it is sent (`keys/locked.rs`).

- The keyboard goes to the lock surface on the pointer's screen (else any);
  before the lock screen has a surface, or after its client died, to nothing.
  A key typed then reaches no one.
- `focus`, a new window, an xdg-activation or foreign-toplevel or X11
  activation, a Space switch, a closed or minimized window, a click: the
  window is raised or placed as asked, but neither active nor given the
  keyboard. A shell sheet that takes the keyboard (a layer surface with
  `exclusive` keyboard) does not get it either, nor does the window under one
  that closes.
- Refused with "the screen is locked": `send-keys`, `type-text`, `snippet-erase`,
  `agent-input` (but `{release}`), and opening the `overview`.
- Only the keymap's `locked` rules apply, to the lock screen; no `binding`,
  no `super` `tap` or `hold`, no claimed `gesture`, no `snippet`.
- An input method's keyboard grab is let go (it grabs again when a field
  activates it after the unlock), and the pointer leaves what it was over (a
  move grab ends).
- Unlocking gives the keyboard to a shell sheet that takes it, if one came up
  meanwhile (a Wi-Fi password, a pairing code), else to the window in front.

## Events

| Event | Fields |
| --- | --- |
| `window-opened` | `window: Window` |
| `window-closed` | `id, frame: Frame\|null, fullscreen`: `frame` is where it last was (on screen, where it waits on another Space, or where it comes back from the Dock; a full-screen window's frame from before, and `fullscreen` true); the shell keeps it as its app's memory (`src/arrange/lib/memory.ts`) |
| `window-placing` | `window: {id, appId, title, width, height, position?: {x, y}, parent?, pid?}`; answer with `place` or `frame`. `parent` as in `Window` (a dialog's own window); `pid` is its app's process when known (the shell puts an agent's launch on the Space it works in by it, `src/agents/desktop/elsewhere.ts`) |
| `window-attention` | `window` |
| `window-space` | `window, space` |
| `window-state` | `window, state: "normal"\|"minimized"\|"hidden"`: a window was minimized, hidden, or shown again, whoever asked (the shell, the person at a title bar, the app itself, a taskbar) |
| `zoom` | `window, on`: an app asked to be maximized (`on: true`, xdg `set_maximized`, X11 `_NET_WM_STATE`; Dashi's unified title bars ask so on a double-click) or not (`on: false`), or a taskbar did (wlr-foreign-toplevel). The shell decides (`src/arrange/arrange.ts`) |
| `window-control` | `window, control: "zoom", alt, double`: a press on the square of a title bar dashi-comp draws (or of a unified window's lights), or a double-click on its title bar (`double: true`); `alt` is whether ⌥ was held. The compositor does nothing else with it: what it means (Fill, its own frame back, full screen) is the shell's |
| `window-grab` | `window, kind: "move"\|"resize", frame, pointer: {x, y}`: the person began to move (a title bar drag or an app's `move`, once the pointer has gone 4 points from the press; until then the window stays put) or resize (the first motion) a window; `frame` is its frame then (at its `configuring` size, if its app has not drawn that yet) and `pointer` where the press was. A resize also ends the window's maximized state. The shell decides the rest (a tiled window dragged out gets its own size back: a `frame` the grab then holds) |
| `window-drop` | `window, zone, frame`: a dragged window was let go while zone `zone` (its index in the last `layout`) showed its preview, `frame`. The shell frames it (`frame`) |
| `fullscreen` | `window, on` |
| `shortcut` | `name` |
| `binding` | `name, window: int\|null, key?, text?, shift?, ctrl?, alt?`; `text` is what the key types with the modifiers held ("a", "A", "é", " "), absent for keys that type nothing (Return, BackSpace, Escape, arrows) |
| `super` | `phase: "tap"\|"hold"\|"chord"\|"up"`; no `tap` or `hold` while locked (a tap then switches to no `afterTap` rules either) |
| `bars-edge` | `inside, output?`; also `inside: false` when a window locks the pointer while it is in the band (no motion will say it left) |
| `edge` | `edge: "bottom", inside`; also `inside: false` when a window locks the pointer while it is in the band, and how it stands again when the lock lets go |
| `outputs-changed` | |
| `pointers` | `touchpad, mouse`: a touchpad or a mouse was connected or went away (what `pointers` answers) |
| `gpus-changed` | none: a GPU was opened, went to sleep, appeared or went away, stopped or started answering, or would not open with a screen on it (`gpus` says how they are now) |
| `session-changed` | |
| `lock` | `locked` |
| `thawed` | `id, reason`: a hold (`freeze`) let go by itself: `timeout`, `lock`, `screens` (one came, went, moved or rescaled), or `replaced` (a new `freeze`) |
| `screen-capture` | `active` |
| `glass-tone` | `namespace, tone` (`#rrggbb`): the mean colour behind the first pane of one of the shell's surfaces (`glass`), blurred and lifted, before the tint, at once for a new pane (its first frame of glass), then when it settles after a change (at most every 120 ms, at least every second while it keeps changing), so its words lean toward it (Frost's vibrant inks) |
| `person-input` | `window: int\|null` (throttled) |
| `overview` | `active` |
| `overview-pick` | `window: int\|null` |
| `overview-key` | `key` (keysym name); not while a shell layer surface holds the keyboard (a press gave it the keyboard: the Desktops row, renaming), whose keys are its own |
| `overview-drag` | `window, x, y`: a press on a window in the open overview became a drag (once per drag; the pointer still reaches the shell's surfaces, so the Desktops row sees where it goes) |
| `overview-drop` | `window, x, y` (over the shell's surfaces too: a drag that began in the overview ends there) |
| `space` | `current, previous, count, rows, screen?`: `current` what the pointer's screen shows, `rows` as `spaces` says them, `screen` the screen whose row changed (none: the shared row, or more than one) |
| `edge-hold` | `edge: "left"\|"right"\|"top"\|"bottom", output, window, count, preview`: the window held in a move grab has rested against that edge of that screen for 400 ms, and again every 400 ms it stays (`count` 1, 2, …); `preview` is whether a drag-to-tile preview shows. Pushing on outward at the edge is not resting for the `layout` zones: their wait starts over, so a push shows no tile preview. What a hold does is the shell's |
| `gesture` | `kind: "swipe"`, then `phase: "begin", fingers` / `"update", dx, dy` / `"end", cancelled` |
| `idle` | `seconds` |
| `active` | |
| `wallpaper` | `path: string, ok, error?` |
| `window-icon` | `window, name: string\|null, path: string\|null` (not sent while xdg-toplevel-icon is off; docs/compositor.md) |
| `bell` | `window: int\|null` (xdg-system-bell) |
| `selection` | `mimeTypes: string[], window: int\|null, x11?: true`: the clipboard (not the primary selection) has a new copy, from a Wayland app, a data-control client, or an X11 app (`x11`); its types (at most 64, each at most 256 bytes) and the window that had the person's keyboard then; when that window is wl-copy's own (wl-copy without data-control maps one for a moment to copy), the app's: the last used other window in wl-copy's session (null for none, or a shell surface). Sent as the compositor takes the copy: a data-control read the shell starts after it gets this copy (or a newer one) |
| `snippet` | `keyword, window`: one of the `snippets` keywords was just typed into that window (the longest, when two end there). The shell decides; `snippet-erase` deletes it |
| `held-key` | `name, down: bool`: a key the shell holds (`held-keys`) went down (`true`) or came up; a key held down sends one of each, never a repeat. Coming up, `chord: true` says another key went down under it (`alone`, `super`), and `tap: bool` whether it was a tap (a key listed with `tapMs`) |
| `desktop-press` | `output, x, y`: a secondary (right) press on the bare desktop, where nothing is under the pointer (no window, no layer surface, no title bar or border, no overview), at `x`, `y` on `output` in logical points from its top-left. The press and its release go no further and the keyboard stays where it was; the shell opens the desktop's menu there (`src/menus/desktop-menu.tsx`, `src/boot/lib/desktop-menu.tsx`) |
