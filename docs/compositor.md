# dashi-comp

Dashi's Wayland compositor: `crates/dashi-comp`, Rust on smithay 0.7 and
calloop. It displays and routes input; the shell decides
(`docs/conventions.md`, "The Rule"). This doc is its design and plan.

## Status

The 0.1.0 source was lost (`RECOVERY.md`); 0.2.0 is a rewrite. **C0 is
done**: nested (winit) and headless backends, xdg-shell with move and resize,
the IPC socket with `subscribe`, `session`, `windows`, and `window-opened` /
`window-closed`, and the `-c` session client; checked in the VM with foot,
and by headless integration tests (`crates/dashi-comp/tests/`). The 0.1.0
binary survives as a reference (outside the repo), and the shell's client,
`packages/shell/src/compositor/client.ts`, is the contract the rewrite must keep:
`docs/compositor-ipc.md`.

## What 0.1.0 Had

Recovered from the binary's panic locations, its dependency list, and the
shell's client:

- **Backends:** `udev/` (DRM/KMS on GBM, `screens`, `hotplug`, `frame`, `gpu`
  for multi-GPU, `gamma`, `edid`), `winit.rs` (nested, for development),
  `devices/libinput.rs`, libseat sessions.
- **Protocols (`handlers/`):** compositor, xdg-shell, layer-shell,
  xdg-activation, xdg-dialog, dmabuf, gestures, screencopy (`serve`,
  `geometry`, `ipc`: per-client grants), a Dashi chrome protocol
  (`chrome_protocol.rs`), and who draws a window's title bar: xdg-decoration
  (`decoration.rs`; Qt, Chromium and SDL ask by it) and KDE's older
  server-decoration, the only one GTK 3 and GTK 4 speak, served from Dashi's
  own clean-room definition of it (`protocols/server_decoration.rs`, from
  `protocols/server-decoration.xml`: no LGPL, D1284); both default to
  dashi-comp's frame, and a client that says it draws its own (a header bar)
  keeps its own (decisions.md D1281).
- **Xwayland (`xwayland/`):** started at login (not in greeter or headless
  mode) on a display known at once, so the session gets `DISPLAY` from the
  start; restarted with backoff if it fails, on the same display. dashi-comp
  is its window manager (smithay's X11Wm): X11 windows join the registry,
  are placed by the shell (`window-placing` with the spot asked for), get
  Dashi title bars unless they draw their own, and get the X input focus with
  the keyboard. Menus and tooltips (override-redirect) go where the app puts
  them. The clipboard and primary selection cross both ways; an X11 app reads
  them only while an X11 window has the keyboard. `_NET_ACTIVE_WINDOW`, which
  X11Wm ignores, is heard on a second X connection (`xwayland/activate.rs`):
  a minimized or hidden window comes back, as does one a pager asks for or
  any while an X11 app has the keyboard; others want attention. A third
  connection (`xwayland/probe.rs`) reads what X11Wm does not:
  `_NET_WM_STATE_FULLSCREEN` set before a window shows, and the screens in
  X11's pixels. A window keeps the size its app asked for in those pixels
  (`scale.rs`), full screen asked before the shell knows the window is told
  once it does, and a full-screen X11 window is sized to its screen's own
  pixels (`fullscreen.rs`; decisions.md D106, D107).
- **Window management mechanics:** `windows.rs`, `layout.rs` (drag-to-tile
  zones), `fullscreen.rs`, `spaces/` (`switch`), `overview/` (`scene`,
  `input`), `motion/` (animations), `grabs/resize_grab.rs`, `title.rs` and
  `controls.rs` (server-side title bars), `cursor.rs`. A Space can be added
  at an index (`space_list.rs`), and a window on a Space that is not shown
  can be placed, framed, and put into or out of full screen there: it waits
  off screen and shows so when its Space does. That is what the shell needs
  to give a full-screen window a Desktop of its own and slide to it once
  (`packages/shell/src/spaces/fullscreen.ts`); `window-state` tells it when a
  window is minimized or hidden however that happened.
- **Session:** `lock.rs`, `idle/` (`protocols`, `ipc`), `keys/` (keymap,
  bindings, ❖ phases, the snippets' keywords watched as the person types, Super told to the window a button is held down in: a ❖-click, ❖ during a drag), `agent_seat/` (a second seat an agent drives, drawn
  with its own pointer), `capture.rs`, `wallpaper/` (`set`, `layer`, `fit`, `video`),
  `outputs/` (`config`, `apply`, `place`, `report`, `chrome`). Pictures decode and dim
  on a worker. GStreamer delivers the first frame even when paused, queues the
  next loop before the last frame and reports errors through the player's bus.
- **IPC (`ipc/`):** `server` (the socket and replies), `incoming` (each connection's requests, read and run), `frame`, `peer` (who connected), `table` (every method, who may ask it, what runs), `methods/` (what each does, by area, with its params and reply as serde types), `protocol/` (the IPC's one Rust definition: `Event`, `Window`, the `outputs` reply, ids and numbers that refuse what is out of range), `grants` (`ipc-clients`).
- Text in the compositor (title bars) with cosmic-text.

## Module Map

The rewrite keeps 0.1.0's shape where it was sound and follows the Rust
conventions: a backend owns its devices, handlers translate protocol requests
into state, IPC carries the shell's decisions in.

```txt
crates/dashi-comp/src/
  main.rs           arguments, logging, picks a backend, runs the loop
  cli.rs            the command line (--backend, --greeter, --no-xwayland, -c)
  state.rs          the compositor's state (one struct, on the loop)
  frames.rs         frame callbacks: the clients on a screen hear to draw the next
  backend/
    mod.rs          the backend facade the rest of the compositor sees
    udev/           DRM/KMS, GBM, libinput, libseat, hotplug, multi-GPU, gamma,
                    EDID, keyboard lights (keyboards.rs), VRR (vrr.rs), the
                    graphics card let go while nothing needs it (sleep.rs; its
                    state machine lifecycle.rs, probes probe.rs, a look at its
                    connectors through DRM alone look.rs, what is still open
                    on it fds.rs, buffers imports.rs, a card gone while open
                    gone.rs), each card's
                    GLES renderer, with no fence per texture drawn (renderer.rs),
                    each screen's frames counted and paced (stats.rs, pacing.rs,
                    report.rs, copy_path.rs) and committed (queue.rs), what
                    the last one shows (picture.rs)
    winit.rs        nested in another compositor's window (a second, virtual
                    screen beside it with DASHI_NESTED_SCREEN=WxH; a window
                    of another size with DASHI_NESTED_SIZE=WxH)
    virtual_screen/ screens in memory for a session with no GPU (an agent's
                    machine, a container): turn.rs says what changed without
                    drawing it, sizes.rs reads DASHI_VIRTUAL_SCREENS
    headless.rs     no screens drawn: IPC and protocol tests (more than one
                    with DASHI_HEADLESS_SCREENS=N)
  handlers/         one module per Wayland protocol (or family): compositor,
                    xdg_shell, layer_shell (layer_visibility unmaps and
                    remaps floating shell surfaces, layer_keyboard orders exclusive
                    surfaces), seat (clipboard, primary selection,
                    data-control, drag and drop: the drag icon rides under
                    the pointer), surface (viewporter, fractional scale, ...),
                    pointer (constraints, relative, gestures, cursor-shape),
                    inhibit, text (text-input, input-method, virtual keyboard),
                    security (security-context), sync (explicit and implicit),
                    toplevel_meta (icons, bell), activation (+ dialog)
  protocols/        protocols smithay lacks: dashi-chrome-v1, wlr-foreign-
                    toplevel, wlr-screencopy (copy_with_damage paced to the
                    refresh, at most 60 fps), ext-image-copy-capture
                    (image_capture.rs), ext-foreign-toplevel-list,
                    xdg-foreign (ported from smithay, with handles the IPC can look up:
                    `window-for-handle`), KDE's server-decoration (smithay's is
                    generated from LGPL text; this is Dashi's own clean-room
                    definition, protocols/server-decoration.xml: D1284)
  render/           scene, one window's elements (windows.rs), title bars, cursor,
                    capture, presentation (present.rs), rounded corners (rounded.rs),
                    depth between windows (depth/: `window-style`), live pictures the shell places
                    (thumbnails/: `space-previews`, `window-thumbnails`), a screen showing
                    another's picture (mirror.rs: `mirror`), frosted glass behind panes
                    (glass/: the shell's `glass` panes and every granted client's
                    ext-background-effect-v1 region and dashi_glass_v1 panes, drawn at the
                    levels `glass-style` sets, a pane its client untints without the level's
                    tint or floor (dashi-chrome-v1 version 5, `untint_pane`: the app tints
                    itself; D1440); decisions.md D710 to D715, D730 to D738); every
                    shader here works in the frame's pixels, so each declares `highp` floats
                    wherever the GPU has them: radeonsi runs `mediump` as 16-bit floats
                    (precision.rs, its tests in each shader's file; D1330); the screen
                    held still for a capture (frozen/: `freeze`, `thaw`, `frozen-pixels`,
                    `capture {frozen}`: each screen's picture and each window's, its shadow
                    with it, kept as GPU textures and drawn under the live overlays and the
                    cursor (scene/held.rs) until let go; decisions.md D1520 to D1522)
  wakes.rs          what woke the event loop: whether idle screens may sleep
  wm/               windows, placement mechanics, frames, fullscreen, spaces, overview,
                    grabs (a move grab survives a Space change), edge holds (edge_hold.rs),
                    sheets (a window attached under another's title bar: IPC `attach`)
  input/            keyboard and pointer routing, decorations, constraints, gestures; a still pointer follows windows moving under it (follow.rs); a slow mouse drawn evenly (smoothing/)
  keys/             keymap, bindings, ❖ phases, snippet keywords (snippets.rs), ❖-click (super_click.rs),
                    keys while locked (locked.rs),
                    the keys the shell holds (held.rs: IPC `held-keys`, the talk key)
  xwayland/         Xwayland and the X11 window manager
  ipc/              socket, framing, who connected, the method table (who may ask what), methods/
  background.rs     blocking work (PNG encoding, file IO) on a thread, back as a calloop event
  outputs/          `outputs`, `output`, `outputs-config`, VRR modes, `mirror` (mirror.rs)
  session/          the session client, trust, a socket's peer held by a pidfd (process.rs), lock, idle, agent input,
                    the screen hold's watch (hold.rs: it ends on its time, the lock, a change of screens,
                    or its shell going; the `thawed` event)
  wallpaper/        pictures (a photo dimmed by night as it decodes), video (GStreamer); true black until named
```

## Milestones

Each milestone ends with the shell running on it in the VM.

- **C0, skeleton (done):** Cargo workspace, winit and headless backends, xdg-shell,
  rendering, IPC socket with `subscribe`, `session`, `windows`, window events.
- **C1, the session boots:** layer-shell (menu bar, Dock, sheets) *(done)*,
  linux-dmabuf *(done: moved up from C3, Vulkan clients such as the Metal host
  need it)*, the window requests and `window-placing` *(done)*, `outputs`
  and `output` *(done)*; then the udev backend on one GPU, keyboard and `keymap`/`binding`/`super`, `focus`,
  `close`, `minimize`, `hide`, `frame`, `place`, `restore`,
  `window-placing`, `outputs`, `output`, `chrome` and server-side title bars,
  cursor, `send-keys`.
- **C2, the desktop (done):** Spaces, overview, `fullscreen` and `bars`, `edges`,
  `gestures`, animations (`animation-target`), `idle`, `power`, `gamma`,
  `outputs-config`, `wallpaper`, `layout` zones, `zoom`.
- **C3, the rest of 0.1.0 (done):** Xwayland, screencopy with grants and `capture`,
  `agent-input` and the agent seat, xdg-activation and attention, dmabuf,
  multi-GPU, lock, xdg-dialog, `person-input`.
- **C4, better than 0.1.0:** see below.

## Better Than 0.1.0

- **The session lock is the compositor's guarantee:** ext-session-lock, so a
  crashed shell leaves the screen locked, not open. While locked the keyboard
  is the lock screen's whatever asks for it (0.5.0: keys typed on the lock
  screen once reached System Settings behind it, after something moved the
  keyboard there): every change of keyboard focus goes through
  `Dashi::set_keyboard_focus` (`session/lock.rs`), which gives it only to a
  lock surface then, and every key is checked again before it is sent
  (`keys/locked.rs`); `send-keys`, `snippet-erase`, `agent-input` and the
  overview are refused, only the keymap's `locked` rules apply, no binding,
  ❖ tap or hold, or claimed swipe goes to the shell, and an input method's
  grab is let go (docs/compositor-ipc.md, "While locked";
  `tests/lock.rs` tries each way in).
- **Games:** direct scanout (done: smithay's DRM compositor puts a client
  buffer on a plane when it can, presentation feedback says zero-copy, and
  per-surface dmabuf feedback offers a scanned-out surface the formats its
  plane takes),
  VRR (done: off, on, or full screen only, the shell's choice per screen),
  pointer constraints and relative pointer (done). A lock or confinement is
  held by the surface the pointer is in, whatever comes to lie under the
  pointer; it takes hold when the pointer is in its window and the keyboard
  too, lets go when the keyboard leaves the window or the overview opens, and
  holds again on the way back. While a pointer is locked no press is the
  compositor's (a light, a title bar, a border), and no edge band or hover
  hears it move: a lock taking hold tells the shell the pointer left the top
  band and the Dock's (`bars-edge`, `edge`) and puts out a lit light. A lock
  asked for by the window with the keyboard while the pointer is elsewhere
  brings the pointer to that window. Xwayland's position hint is read in its
  own pixels, and only followed inside the window. A full-screen window's
  hidden title bar takes no press (`input/constraints.rs`, `input/claims.rs`,
  decisions.md D95 to D98). Tearing control waits on async page flips in
  smithay's DRM compositor.
- **An even pointer with a slow mouse (done, 0.10):** a mouse that reports
  133 times a second puts one report in some 75 Hz frames and two in others,
  so a fast swipe drawn at the last report stepped 53, 79, 48, 89 points.
  `input/smoothing/` keeps the last few relative reports with their event
  times and draws the pointer where it was one report gap ago (measured over
  the last 16 gaps, 10 ms at most), between the two reports around that
  time: never past the last one, so a stop or a turn is never overshot. A
  steady swipe's frame-to-frame spread falls from 19–28 % to 1.4–2.9 % at
  60, 75 and 120 Hz, 7.5 ms late. Devices that report 1.5 ms apart or closer
  (a 1000 Hz mouse) are drawn as they come; a trackpad is measured like a
  mouse. Only the drawing moves: clicks, hover, focus, grabs and what apps
  hear keep the true place, and the window a move carries, a drag's icon and
  a dragged window in Mission Control are drawn from the same place as the
  pointer; while a window is resized the pointer is drawn at its true place,
  as its edge is. A warp (anything that moves the pointer but a report: the
  agent's hand, a lock's hint, a screen gone), a locked pointer, another
  screen or device and an absolute device start afresh at the true place;
  after a pause (25 ms without a report) a motion starts from where the
  pointer rested, never a glide across. A pointer at rest is drawn at its
  true place one gap after its last report, inside the frames a screen
  already looks for after input (wakes.rs), so nothing more is drawn. The
  cursor stays on its cursor plane as before. Settings › Mouse › Smooth
  pointer turns it off live (`input` `mouse.smoothing`; decisions.md D1660
  to D1665).
- **Explicit sync (done):** linux-drm-syncobj when the drawing GPU can wait on
  syncobjs; otherwise commits wait for their dmabufs (implicit sync).
- **Software rendering (done):** when the GPU chosen to draw has only a
  software EGL driver (a VM without 3D, `nomodeset`), it draws on its card
  node with llvmpipe into linear buffers, so the live image starts anywhere.
- **The graphics card sleeps (done, 0.5.0):** a GPU that does not draw (a
  laptop's NVIDIA card beside the AMD or Intel GPU that drives the panel) is
  held open only while it is needed: a screen connected to it, client
  buffers only it can read, or the shell's `gpu-keep`. 10 s after the last
  of those, dashi-comp drops its renderer and EGL display, its GBM device and
  its DRM fd (handed back to the seat), so the card can runtime-suspend, and
  the log names any fd still open on it (`udev/fds.rs`, from
  `/proc/self/fd`: its card and render nodes, and `/dev/nvidia*` when its
  driver is NVIDIA's). Asleep, it is only a path: udev's hotplug uevent comes
  without the device open, and the connectors' sysfs `status` (the kernel's
  last probe, read without waking it) says whether to open it, which happens
  on its own when a screen is plugged in. When sysfs can't say (a connector
  never probed, or a change event while sysfs says nothing is connected), a
  probe's thread looks: it opens the card's node, probes each connector
  through DRM ioctls and closes it (`udev/look.rs`), and the card is opened
  (GBM, EGL) only if a screen is there (D1400).
  Clients are told the drawing GPU (dmabuf feedback, Xwayland's glamor), so
  a game offloaded to the card (PRIME render offload, Steam's
  `__NV_PRIME_RENDER_OFFLOAD`) renders there and hands buffers the drawing
  GPU reads directly: the compositor needs no card for it. A buffer no open
  GPU can read wakes the sleeping ones for the import (its answer to the
  client waits for that, the event loop does not), and the card stays open
  while such buffers live. `gpus` reports each GPU, `gpus-changed` says when
  that changes; the shell no longer counts dashi-comp among the card's
  holders. The rules (what holds a card, the grace, probes, retries) are a
  pure state machine with its tests (`udev/lifecycle.rs`); `udev/sleep.rs`
  carries them out.

  *What held the card before (0.4.0 to early 0.5.0):* every GPU udev listed
  was opened at start and kept all session: the seat's fd for
  `/dev/dri/card0` (libseat's `TakeDevice`, so logind held a copy too), the
  `DrmDevice` on it with its event source and `DrmOutputManager`, a
  `GbmDevice` on that fd, an `EGLDisplay` on the GBM device (NVIDIA's EGL
  opens `/dev/nvidiactl` and `/dev/nvidia0` for it) and, through the
  `GpuManager`, a `GlesRenderer` with its EGL context on the card's render
  node. The `DrmScanner` holds no fd of its own. Any one of those keeps the
  card in D0 (with NVIDIA's runtime D3 in its coarse mode, or off); all of
  them go now when it sleeps.

  *What still held it in 0.10.0 (found 2026-12-07, D1400):* NVIDIA's userspace
  driver (libEGL_nvidia, its GBM backend, libnvidia-allocator) keeps the
  `/dev/nvidia0`, `/dev/nvidiactl`, `/dev/nvidia-modeset` and render-node fds
  it opened for the life of the process: eglTerminate, gbm_device_destroy and
  the seat's close of the DRM fd leave them (smithay logged "Dropping device"
  for card0; `fuser` still found dashi-comp on `/dev/nvidia0` ×12,
  `/dev/nvidiactl` ×4, `/dev/nvidia-modeset` ×2 and `renderD129` ×2; niri
  issue 3993 reports the same). On the G14 the card was opened only to look:
  a change event 5 ms after it appeared (it had been off at boot) met a card
  never opened (`since: None`), so dashi-comp opened all of it, saw no screen
  and let it go 10 s later, with NVIDIA's fds staying. Now a look never loads
  the card's libraries, and udev's hotplug events for render nodes (smithay
  passes them on as GPUs: "a GPU with no screen … renderD129") are skipped.
  Once a real need opened the card (a screen on its port, a game's buffer),
  NVIDIA's fds still stay after it is let go, and the log says so. With
  NVIDIA's runtime D3 in its fine-grained mode an idle open fd doesn't keep
  the card awake (the first open's coarse reference is dropped again; only
  work on the card holds it), so they matter where that mode is off or coarse.

  *A card that falls off the bus* (the G14's: pciehp "Link Down", then
  nvidia-modeset "Error while waiting for GPU progress" forever, and every
  call on the card hangs in the driver) must not take the session with it.
  So every opening is probed first (`udev/probe.rs`): a thread opens the
  card's node, reads its connectors and closes it, and only when that answers
  does the event loop open it through the seat and set up DRM, GBM and EGL
  (for a look, only if a screen is there). A probe that does not
  answer in 3 s marks the card stuck (`gpus`: `answering: false`): nothing
  wakes it or looks at it until that thread comes back (or udev removes the
  card); the thread may stay in the kernel for good, the loop never waits.
  A probe the kernel refuses (cardwire blocks the card's nodes in Integrated
  mode) leaves the card asleep; with a screen connected it is tried again
  after 2 s, doubling to a minute, and `gpus-changed` tells the shell, whose
  Automatic graphics switches to Hybrid for a screen on the card, so the
  screen lights up then. A card udev removes while open is let go off the
  event loop (`udev/gone.rs`), since letting it go makes calls on the card
  (smithay restores its CRTCs and drops DRM master, the renderer makes its
  EGL context current to delete its objects, logind closes its copy): its
  screens leave the compositor, its renderer is leaked on purpose (GL lives
  on the event loop's thread; a stand-in on the drawing GPU takes its place
  in the GPU manager), the seat is not asked, and its device, scanouts and
  fd are dropped on a thread of their own, which a dead card stalls instead
  of the session. A card whose sysfs entry is gone when its grace ends is
  let go the same way. A thread stuck in the driver may keep dashi-comp
  from exiting at logout; the session above it is already over then. Left to chance: a card that hangs
  while open with a screen on it and is never removed, since drawing that
  screen (the page flip, the copy to the card) is on the event loop.
- **Presentation time (done):** feedback at the vblank, from DRM's timestamp.
- **Dark screens pace their clients (done, 0.5.0):** a screen blanked by
  `power {on: false}` (the shell, after `idle.blankAfterSeconds` without the
  person's input) used to stop its loop, and with it every client's frame
  callbacks: an agent working on through `agent-input`, which isn't the
  person and doesn't wake the screens, saw every window frozen in its last
  frame (reviews 20 and 21's "display freeze", five minutes after login each
  time; the agent's screenshots are drawn on demand from the clients' last
  buffers, so they looked live). A dark screen now sends its clients frame
  callbacks once a second, at its refresh for five seconds after an agent's
  input, and at once on that input (`udev/pace.rs`); every window on it hears,
  one opened while dark included. A screen has one timer at a time: asking
  for a sooner frame replaces it, so kicks from `power`, a new screen or the
  watchdog never start a second loop.
- **Lost vblanks (done, 0.5.0):** a screen draws its next frame only after the
  last one's page-flip event, so one that never came would stop it for good.
  A second without it, the frame is given up on (`udev/flip.rs`,
  `udev/watchdog.rs`): one warning per stall naming the screen, the scanout
  lets the frame go, and the screen draws again; a vblank that turns up later
  is ignored, or recognized by its timestamp as the old frame's. The nested
  (winit) backend has no such wait: each redraw asks for the next.
- **Refused frames (done, 0.7.0):** on an AMD laptop the display refused every
  frame (the atomic commit failed with EINVAL, "Page flip commit failed")
  while one window was up, 112 times a second for 15 s, and nothing new
  reached the screen (review 12-flip). smithay 0.7 tests a plane's state only
  when it looks different, so a state the driver refuses can get through
  untested, and on a refusal it marks only a client buffer on the primary
  plane as failed: one on an overlay or the cursor plane was tried again each
  frame. Now a refusal steps down (`udev/planes.rs`): the next frame keeps only
  the cursor plane, and the one after that, if refused too, uses no planes,
  the cursor drawn into the picture. Every plane is tried again after 5 s
  (doubling to a minute while retries are refused), or a second after a
  refusal when the screen's windows change. The log has one warning when a
  run starts ("the screen refused a frame: drawing with …", naming what was on
  planes) and one summary when it ends ("planes back on", with the count, the
  seconds, and what drew meanwhile). EBUSY, a flip still pending, is not a
  refusal: the watchdog above handles it as before.
- **Idle screens sleep (done, 0.7.0; 0.10.0):** a lit screen that has
  nothing new to draw used to look again every refresh, rebuilding its scene
  to learn that nothing changed (every window's title bar walked, the
  elements diffed), forever. Now a screen sleeps after 30 turns with nothing
  new since it was poked (input, an IPC request that changes something, the
  compositor's own motion: what starts a fade), and 3 after a client's
  request or a frame it drew, looking once a second (and pacing its clients'
  frame callbacks so) until something wakes the event loop (`wakes.rs`,
  `udev/frame.rs`). A client's changes come in its own requests, each of
  which wakes the screen at once, so one that draws a few times a second (a
  tag that breathes) is drawn as it commits and its screen sleeps in
  between: 30 turns after each frame kept it at the refresh for as long as
  the client ran (decisions.md D1342). A request that only answers
  (`windows`, `outputs`, `session`, …) wakes nothing (`ipc/incoming.rs`,
  D1344). A poke wakes it at once and keeps it looking for another 30 turns;
  any other wakeup (a timer or a channel: a slide's or the overview's frame
  timer, a video frame, the idle watch's tick every half second) makes it
  look once, and it sleeps again at once if nothing changed. A look whose
  picture is the one on screen (its elements as the damage tracker sees
  them, the planes, the mode) draws nothing, not even smithay's repaint of
  an older buffer from its age, which flipped a copy of each change
  (`udev/picture.rs`, D1341). What moves by itself draws something new each
  frame, so its screen stays awake while it runs. The nested (winit) backend
  is unchanged.
- **Virtual screens (`--backend virtual`, D1842):** a whole session with no GPU,
  seat or window: `DASHI_BACKEND=virtual` for `dashi-session`, and
  `DASHI_VIRTUAL_SCREENS=1920x1080@60,1280x1024` (four at most; one of
  1920 × 1080 at 60 Hz by default). A turn follows the rules above, but only
  works out the damage, for frame callbacks and presentation times: no frame is
  painted. `capture`, `freeze` and screen copying paint theirs when asked, on
  the CPU (llvmpipe, never a GPU). Clients are offered no dmabuf, so they draw
  into shared memory, and glass is not frosted.
- **Screens on another GPU (0.10.0):** a screen connected to a card that
  does not draw (the G14's HDMI-A-1 on its NVIDIA card) is composed on the
  drawing GPU into a LINEAR buffer the other card imports, and that card
  copies it into its own scanout buffer (smithay's MultiRenderer; a CPU copy
  only if no shared buffer works). Client buffers stay on the drawing GPU;
  none is scanned out directly there. Each screen keeps its own timer and
  vblanks, on the one event loop. Every screen counts its frames
  (`udev/stats.rs`: frames, late frames and missed vblanks, the time to draw,
  commit, for the GPUs and to the vblank; `udev/copy_path.rs` hears which way
  smithay set up), says so every 10 s in the log while another card shows a
  screen or with `DASHI_FRAME_STATS=1` (`udev/report.rs`), and answers
  `frame-stats`. A screen whose frames come late starts drawing them earlier
  (`udev/pacing.rs`), and a commit that cannot carry the GPUs' fence waits
  for it on the loop (`udev/queue.rs`). decisions.md D510 to D513.
- **Title bars per scale (done, 0.7.0):** each window keeps its title bar
  image per screen scale (`wm/by_scale.rs`, up to four), so two screens at
  1× and 2× (or a capture at another scale) don't draw each other's out every
  frame.
- **Keyboard lights (done):** Caps, Num, and Scroll Lock on every keyboard.
- **Rounded corners (done):** windows Dashi frames are rounded at the
  Appearance radius (`chrome {radius}`): the bottom corners under Dashi's title
  bar, all four on a unified window, and all four on a window that draws its
  own frame while it is maximized (Fill: its own corners and shadow go then);
  a texture shader on the main surface (render/rounded.rs), so such a surface
  is never scanned out directly. It is opaque where its client says, less the
  cut corners (render/rounded/corners.rs), so a frame of the window in front
  draws nothing of what is behind it but through those corners.
- **Depth between windows (done, 0.4.0):** the shell's `window-style` look:
  a shadow under each window (deeper on the focused one, cross-faded), a
  hairline just inside its frame, an optional ring outside the focused one's;
  one closed-form pixel shader per side (render/depth/: a Gaussian-blurred
  rounded rectangle by erf on its distance field, no blur pass), cut out
  where the window is, clipped to the window's screen, drawing and damaging
  only the bands around the frame. Full screen windows and clients that draw
  their own shadow get none.
- **Window controls:** 0.1.0's "Shapes": a circle closes, a bar minimizes, a
  rounded square zooms, asleep in ink straight on the bar (no pebble, D1450), faint on an unfocused
  window, the hovered one lit in red, peach or green, grown 1.18× under its
  white glyph (M4, decisions.md D1192); the same as the shell gives GTK apps
  that draw their own header bar (appearance/lib/gtk-css.ts), and the very
  frame Qt apps and GTK windows without a header bar wear (D1281). A unified
  window (dashi-chrome-v1) keeps them in full screen, where they are when
  windowed and working the same (the square, with or without ⌥, leaves full
  screen: the shell's call), since its app keeps their place (`controls`)
  clear in its toolbar; the hidden menu bar is not in their way. They sit on
  the middle of that toolbar's row, as high as the shell says (`chrome {row}`,
  38 at the default text size: Text size grows it, decisions.md D1165), and
  `controls` reports their strip that high. A title bar
  goes in full screen, and windows without Dashi's chrome stay edge to edge.
  Wherever a window is drawn small or moving (the overview, a flight to the
  Dock, a Desktop sliding in, the shell's window and Desktop pictures), its
  title bar or lights shrink with it, whole, at the same spot. Its app may
  hide a unified window's lights for a while (dashi-chrome-v1 version 4,
  `set_controls_visible`: a sidebar that holds them, hidden; D1430): they
  fade out in 140 ms (at once with Reduce Motion), are drawn nowhere, and a
  press or a hover where they were is the surface's, until it shows them
  again or goes standard. It may also place them (version 6,
  `set_controls_origin`: a sidebar on the right, or floating in; D1540):
  they are drawn and pressed at that spot of the window, kept inside it,
  until it places them again or goes standard.
- **Modern protocols (done):** fractional scale (each surface hears the
  scale of the screen it is mostly on; a window across two keeps its screen
  until another holds a tenth of it more, handlers/scale_screen.rs, D1800;
  a popup draws at its window's or its panel's scale from before its first
  configure and follows it, D1805)
  and viewporter, single-pixel buffers,
  alpha modifier, content type, cursor-shape, pointer constraints and
  relative pointer, pointer gestures (pinch and hold go to clients; a swipe
  the shell claims goes to it), idle-inhibit (while its surface is on
  screen), keyboard-shortcuts-inhibit (activated at once; ❖ and the built-ins
  stay Dashi's), text-input and input-method (an input method's candidate
  popup goes under the caret, above it near the screen's bottom, kept on
  its screen, for windows and layer surfaces alike; the shell runs the input
  method, `packages/shell/src/input-method.ts`; Metal's fields report their
  caret and take the composition and the commit through mirin's text input,
  and turn text input off in a password field, so the input method never
  sees one; a key the keymap binds, the open launcher's Tab, Home, End, Page
  Up and Page Down among them, is the keymap's even mid-composition, since
  bindings come before the input method's keyboard grab), virtual keyboard
  (the shell's processes only), xdg-toplevel-icon (`window-icon`; off for now: smithay 0.7
  disconnects Chromium for destroying an icon's buffer after the icon),
  xdg-system-bell
  (`bell`), xdg-foreign, ext-image-copy-capture with ext-image-capture-source
  and ext-foreign-toplevel-list (screen and window sharing through newer
  portals; shm buffers, paced to 60 frames a second).
- **Sandboxing (done):** security-context, so a Flatpak app never reaches a
  privileged protocol even though it runs under the shell, nor screencopy
  even if granted to its executable path.
- **Tests:** the headless backend runs IPC and protocol tests in CI without a
  GPU; the virtual one, what a picture shows.
- **A greeter mode** for Dashi's own login screen (below).

## Login Screen

0.1.0 borrowed one: SDDM's greeter in Weston's kiosk shell. 0.2.0 has its own:

- **greetd** runs the login: PAM, sessions, the user switch. Dashi does not
  write that part.
- **The greeter** (`packages/greeter`, `@dashi/greeter`) is TypeScript drawn by
  Metal: it talks to greetd's IPC (`$GREETD_SOCK`) and draws `@dashios/ui`'s
  `LoginScreen`, two steps built from the lock screen's parts (decisions.md
  D1832), on one screen, with the wallpaper alone on the others. It sends
  `glass-style` as the shell does, so its sheet is frosted.
- **dashi-comp in greeter mode** (`dashi-comp --greeter`) shows it with less:
  no Xwayland, no wlr-foreign-toplevel, no screencopy, no data-control.
