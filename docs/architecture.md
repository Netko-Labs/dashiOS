# Architecture

How Dashi's pieces start, what each owns, and how they talk. The rule they
follow is in `docs/conventions.md`: Rust displays; TypeScript decides; the UI
is defined in TypeScript and drawn by mirin Metal.

## Processes

```txt
greetd
├─ dashi-greeter (login)            sh, as the greetd user: the login screen
│  └─ dashi-comp -c '<bun> packages/greeter/src/main.tsx'
│     └─ greeter                    Bun: greetd IPC, LoginScreen drawn by one Metal host
└─ dashi-session (after login)      sh: the session's environment, then exec
   └─ dashi-comp -c '<bun> packages/shell/src/session.ts'
      │                             Rust: Wayland, DRM/KMS, libinput, Xwayland
      └─ session supervisor         Bun: systemd --user/D-Bus activation, restarts the shell
         └─ shell (src/main.tsx)    Bun: menu bar, Dock, sheets, Settings, system services
            │                       (on a TV src/television/main.tsx: its home, no desktop)
            ├─ mirin-metal-host ×N  one per shell surface (layer-shell), draws React with sumi
            └─ apps/<name>/main.tsx Bun, one process per first-party app
               └─ mirin-metal-host  its window
systemd --user (D-Bus activated)
└─ dashi-portal (apps/portal)       Bun: xdg-desktop-portal's backend for Dashi
   └─ mirin-metal-host ×N           one per open dialog, from a warm host

systemd --user
└─ dashi-applet-<id>.service        one per installed applet, started by the shell's launcher
   └─ bin/dashi-applet-run.ts       Bun: the applet's D-Bus proxy, then its sandbox
      ├─ xdg-dbus-proxy             only the bus names and calls its permissions allow
      └─ bwrap → the applet         Bun on its main.js, sandboxed (docs/applets.md)
         └─ mirin-metal-host        its popover (layer-shell, granted while open) or window
```

- **The greeter** (`packages/greeter`, `session/dashi-greeter`) is Dashi's
  login screen: greetd runs it in its own `dashi-comp`; it logs the person in
  through greetd's IPC (PAM stays greetd's), starts the session they pick,
  and ends its compositor so greetd can hand over the screen. 0.1.0 borrowed
  SDDM in Weston's kiosk shell instead. With the `dashi-tv` package
  (`/usr/share/dashi/tv`, or `DASHI_GREETER_TV=1`) it is the TV's own
  (`TvLogin`), laid out 540 points tall and worked with a remote, and a PIN
  signs in (`docs/tv/design.md`, "Signing in"; D1702, D1712).
- **dashi-session** (`session/dashi-session`) sets the environment (toolkits,
  locale, Flatpak exports, the user bus) and replaces itself with the
  compositor. Paths come from where it lives: an install prefix or a checkout.
- **dashi-comp** owns the screens and input and runs the supervisor as its
  Wayland client (`-c`). When it exits, the session is over.
- **The supervisor** (`src/session.ts`, `src/session/`) tells systemd and D-Bus
  the display, starts `dashi-session.target` (and with it
  `graphical-session.target`, which portals need), and restarts the shell when
  it crashes. When the session is told to end, the first thing it does is ask
  systemd to stop that target, without waiting (`stopSessionTargetNow`): a
  logout ends the login's scope and kills what is left of the session before
  the shell has stopped, and a target left up kept Voice and the portal
  backend running at the login screen.
- **Reloading the shell** (`dashi-session reload-shell`, `src/session/reload.ts`)
  loads a newly installed shell without logging out (decisions.md D1420 to
  D1427). The supervisor writes its pid to `$XDG_RUNTIME_DIR/dashi-session.pid`
  (only the session that owns the display) and takes SIGUSR1 as "reload": it
  stops the shell as at logout (SIGTERM, its process group killed after 3 s)
  and starts the installed one at once. That is not a crash: no
  pause, no count, no giving up. Apps (their own process groups), their
  windows and the compositor stay; the shell's own Metal hosts go with it and
  come back from the installed binary. The command says, one line each, what
  a reload cannot load, judged by `/proc/<pid>/exe` pointing at a replaced
  file: "The new compositor loads at the next login." and "Open apps keep the
  old Metal host until they are reopened."; then it waits up to 10 s for the
  new shell and names its pid. The supervisor itself (`src/session.ts`,
  `src/session/`) keeps the code it started with until the next login. The
  shell logs the build it starts (`dashi-shell: starting (pid …, Dashi
  <version>)`, from `/usr/share/dashi/VERSION`) and when the menu bar and
  the Dock first draw, so `dashi.log` shows how long they were missing.
- **The shell** (`src/main.tsx`) is the desktop's logic: window placement,
  shortcuts, Spaces, the overview's plan, displays, power, network, Bluetooth,
  sound, notifications, accounts, polkit, Flathub, agents. Its UI is React,
  each surface drawn by its own Metal host. `main.tsx` is only the start-up
  order: each piece starts in `src/boot/` and registers how it stops as it
  starts (`boot/services.ts`), so on SIGTERM, or when its compositor or its
  menu bar goes, the shell stops everything in the reverse order it started.
- **The TV's shell** (`src/television/main.tsx`, `docs/tv/design.md`, D1708)
  runs in its place where `dashi-tv` is installed (`src/session/lib/shell-entry.ts`,
  by `src/shared/machine/television.ts`; `DASHI_TV=1` or `0` says otherwise): the home, apps that fill the screen, the
  remote's keys. It starts the pieces of `src/boot/` a session needs underneath
  and none of the desktop's. A shell changes from one to the other at the next
  login, not at a reload, when the supervisor is older than it.
- **Apps** (`apps/*`) are separate Bun processes on the app kit (`apps/kit`),
  each with a Metal window, a control socket, and menus served to the shell.
  A close from outside (the close control, ❖W, ❖Q, the Dock's Quit, logging
  out: the compositor's `close`, `xdg_toplevel.close`) is a request mirin's
  host hands the app (`MIRIN_METAL_CLOSE=ask`): the kit closes at once unless
  the app answers it (`apps/kit/close.ts`), and an app with something to lose
  holds the window and asks. Log Out, Restart, and Shut Down from the menus
  ask every window to close first and wait for the answers
  (`src/closing-apps.ts`); a hung app is still ended by Force Quit, or by
  going anyway. On a television (`src/shared/machine/television.ts`) an app
  with a view for it draws that in place of its window's (`@dashi/ui/tv`'s
  page and grid; Files, `apps/files/lib/tv/`), and the TV's shell lets the
  remote step in it (`docs/tv/design.md`, "Apps"; D1716).
- **Applets** (`docs/applets.md`) installed from Packages (its Menu bar applets, the Applet Store folded in) run each in
  bubblewrap with only what their manifest asks for, as systemd user units
  outside the shell's processes, so nothing the compositor trusts the shell
  with reaches them; the shell's launcher (`src/applets/launcher.ts`) starts
  and stops them, and listens on a socket of their own.
- **dashi-mcp** (`session/dashi-mcp`) bridges an agent's MCP stdio to the
  session's socket (`$XDG_RUNTIME_DIR/dashi-mcp.sock`), which it connects
  to at the agent's first tool call: `initialize` and `tools/list` it
  answers itself, so a chat that never uses Dashi never reaches the shell
  (decisions.md D140); the person at the
  screen consents before an agent sees or does anything. The tools it lists
  are the agents' part of the shell's action registry (`docs/actions.md`).
  Each call runs as that agent (`src/acting.ts`), so a setting it changes
  is listed under its name in Settings' Recently changed, with Undo
  (`src/settings-app/changes/`, kept in
  `$XDG_STATE_HOME/dashi/settings-changes.json`); Settings › Agents lists
  each agent, what it may do, what it did lately, and takes it back.
- **dashi-open** (`session/dashi-open`, `bin/dashi-open.ts`) hands a
  `dashi://` link to the session (`$XDG_RUNTIME_DIR/dashi-links.sock`); the
  shell's `x-scheme-handler/dashi` entry runs it for `xdg-open`. A link never
  runs a destructive action (`docs/actions.md`).
- **dashi-secretd** (`crates/dashi-secretd`, `docs/secrets.md`) is the vault:
  a system service with its own user (`dashi-secret`), socket-activated on
  `/run/dashi-secretd/socket`. The login opens it through PAM
  (`dashi-secretd-pam`, run by `pam_exec`); it refuses every caller in an
  agent's cgroup. **dashi-secret-bridge** (a user unit the supervisor starts)
  serves it to apps as the Secret Service and the portal's Secret; without
  the vault, the supervisor starts gnome-keyring as before.
- **dashi-signin** (`crates/dashi-signin`, `docs/signin.md`) sets a PIN and
  automatic sign-in, as root, each time through polkit. Its PAM helper
  answers for the PIN in `sudo`'s and polkit's stacks, and on a TV in
  greetd's (D1712). Nothing of it runs
  between questions.
- **dashi-remote** (`crates/dashi-remote`, `docs/tv/design.md`) is a system
  service with its own user: it hears a paired Siri Remote through BlueZ, and
  presses keys on a virtual keyboard that has thirteen keys and no others
  (D1701). Its touch is a virtual trackpad, or arrow keys while the TV's home
  asks for them (D1710, D1713). It runs from boot, so the login screen has it.
- **dashi-home** (`packages/home`, `docs/tv/design.md`) is a system service
  with its own user: it alone holds the Home Assistant token, and gives the
  TV's home the few tiles `/etc/dashi/home.json` names, over
  `/run/dashi-home/home.sock` (D1703).
- **dashi-play** (`crates/dashi-play`, `docs/play.md`) plays a film: no
  service, a process Library (an app a TV has) starts for one film and ends
  with it, as the person. It decodes with GStreamer, plays the sound, and
  hands each picture to Library's window through mirin's `Embed`; a file
  that breaks a decoder ends that process and nothing else (D1721).
- **dashi-voice** (`crates/dashi-voice`, `docs/voice.md`) is Dashi's voice:
  a user service, socket-activated on `$XDG_RUNTIME_DIR/dashi-voice.sock`
  (`dashi-voice.socket`, wanted by `dashi-session.target`). It hears the
  microphone only while the shell asks it to (Silero VAD, Parakeet, Whisper)
  and speaks what the shell gives it (Kokoro), on ONNX Runtime, all on the
  machine. It has no network: a unit of its own fetches the models when the
  person turns Voice on. It refuses every caller in an agent's cgroup.
  The shell's side is `packages/shell/src/voice/` (docs/voice.md, "The
  shell's side"): the talk key (a key the compositor holds for the shell),
  the menu bar's chip and captions, Settings › Voice, and `ask_person`.
- **dashi-agent** (`session/dashi-agent`, `src/agents/sandbox.ts`) runs an
  agent in the agent sandbox, a `dashi-agent-*.scope` with bubblewrap, so it
  can use secrets through Dashi but never read them.
- **dashi-dialog** (`session/dashi-dialog`, `apps/dialog`) shows a dialog for
  a shell script, on Zenity's command line, stdin, stdout, and exit status
  (0 OK, 1 Cancel or closed, 5 timed out, 255 an error), so it can stand in
  for `zenity` (Steam's scripts call it). It is an app on the kit
  (`dev.dashi.dialog`), one process per dialog, not in the launcher. It draws
  the message dialogs, `--progress`, `--entry`, `--password`, `--list`,
  `--text-info`, `--scale`, `--calendar`, and `--file-selection` (Files'
  own chooser, `src/shared/file-browser/`, as the portal's is); `--forms`,
  `--color-selection`, and `--notification` exit 255 for now.
- **dashi-hardware** (`crates/dashi-hardware`) is Dashi's one privileged
  helper for what a laptop's kernel exposes: firmware attributes, platform
  profiles, the charge limit, fan curves, the keyboard light, cpufreq boost
  and EPP, and AMD's SMU mailbox (the Curve Optimizer). A Rust system-bus
  service (`dev.dashi.Hardware1`), D-Bus activated, root, with a polkit
  action per kind of change. It enforces ranges and decides no policy; the
  shell (`src/power/`, `src/graphics/`) and ASUS Control call it. Its
  contract is `docs/hardware.md`. Graphics switching is cardwire's own
  daemon (`dashi-graphics`), which the shell talks to directly.
- **dashi-share-picker** (`session/dashi-share-picker`,
  `bin/dashi-share-picker.ts`) is xdg-desktop-portal-wlr's `chooser_cmd`
  (`session/xdg-desktop-portal-wlr.conf`, installed as
  `/etc/xdg/xdg-desktop-portal-wlr/Dashi`). When an app asks to share the
  screen, the portal runs it; it asks the shell over
  `$XDG_RUNTIME_DIR/dashi-share.sock`, the shell shows every screen and
  window as a live picture (`src/share-picker/`), and it prints the choice
  as the portal reads it (`Monitor: <output>`, `Window: <toplevel id>`), or
  nothing when the person cancels.
- **dashi-portal** (`session/dashi-portal`, `apps/portal`) is Dashi's
  xdg-desktop-portal backend; see "The portal" below.

## The portal

Apps ask the desktop for files, permissions, Open With, printing, the look,
and keeping the screen awake through xdg-desktop-portal, which hands each
request to a backend. `session/dashi-portals.conf` makes Dashi's the default;
screen capture stays with xdg-desktop-portal-wlr and Secret with
gnome-keyring. xdg-desktop-portal-gtk is not installed.

- **The process.** `dashi-portal` owns `org.freedesktop.impl.portal.desktop.dashi`
  and serves `/org/freedesktop/portal/desktop`. xdg-desktop-portal starts it
  by D-Bus activation (`org.freedesktop.impl.portal.desktop.dashi.service`,
  which starts the `dashi-portal` user unit); `dashi.portal` lists FileChooser,
  Settings, Access, AppChooser, Inhibit, Print, Notification, Account, Email
  and DynamicLauncher. Its bus connection is an `FdService` (`src/shared/dbus/fd-service.ts`:
  a worker thread blocks in `poll` and reads the socket with SCM_RIGHTS),
  because Print's document arrives as a file descriptor, which Bun's own
  sockets drop. The unit is `PartOf=graphical-session.target`, so the
  backend ends with the session, and each session stops any backend still
  running as it starts (`STALE_UNITS`): after an update and a new login, the
  next dialog runs the new code. A checkout's session links the files into
  the user's data folder instead and writes its own unit,
  `dashi-portal-checkout.service`, in `~/.config/systemd/user`
  (`src/session/lib/portal-files.ts`); an installed session removes them.
- **Dialogs** are Metal windows, React through `@mirinjs/metal` as the
  first-party apps are, one host per dialog, taken from a warm host
  (`src/shared/metal/host.ts`) so a dialog opens as fast as a sheet in Dashi's apps.
  Each is a sheet on the window that asked: xdg-desktop-portal passes that
  window as `wayland:HANDLE` (an xdg-foreign export) or `x11:XID`. mirin's
  host can't import a foreign handle itself, so the shell does the
  parenting: before opening the window, dashi-portal tells the shell
  (`dev.dashi.Shell.Portal1.ExpectSheet`, `src/shared/portal-host/protocol.ts`) the
  one-off title it will have; when that window asks to be placed, the shell
  resolves the handle (IPC `window-for-handle`) and attaches the dialog to
  it (IPC `attach`). The compositor keeps a sheet under its parent's title
  bar, above it, on its Space, without a title bar of its own, and gives it
  the keyboard and the presses the parent would get. With no parent the
  dialog is an ordinary window, opened at once: a question from an app with
  no window (Access, Account) does not wait in the menu bar. Dashi's own
  apps (Preview's Open, Settings' Add Photo, Calendar's import:
  `src/shared/portal/file-chooser.ts`) have no handle to give, a Metal
  window exports none, so they name their window by their process,
  `dashi:PID`, and the shell finds it: a window of Dashi's own that this
  process (or its Metal host) draws, the focused one first
  (`src/portal-host/sheets.ts`, decisions.md D125).
- **What is the shell's stays the shell's.** Holds (Inhibit) go to the
  shell's `InhibitStore` (`src/inhibit/`), which idle reads: while an app
  holds, the screens don't blank and the computer doesn't sleep; Keep
  Awake's menu lists the holds with Allow Sleep. Keep Awake itself
  (`src/keepawake/`) is one more hold, with logind blocks on `idle:sleep`
  and, for its lid option, `handle-lid-switch`: Dashi then handles the
  lid (shut with no monitor, it locks and holds the screens dark while the
  session runs; decisions.md D900–D914). The shell also serves
  `org.freedesktop.ScreenSaver` for apps that skip the portal. A caller
  that leaves the bus (an app that dies, or dashi-portal) lets go of its
  holds; xdg-desktop-portal closes a dead app's Request, and its hold goes
  with it. "Add to Dock" (DynamicLauncher) pins the launcher
  xdg-desktop-portal writes (`src/portal-host/launchers.ts`).
- **Interfaces.** FileChooser opens on recent files that pass the app's
  filters, with search (LocalSearch, as the launcher's) focused, then
  folders; Settings serves `org.freedesktop.appearance` and the GTK keys from
  Dashi's own settings (Control Center's Dark Mode, settings.json), with
  SettingChanged; Print sends jobs to CUPS over IPP (`apps/portal/print/`);
  Notification goes into Dashi's notification server; Email opens the
  default mail app with the draft.
- **What was answered.** xdg-desktop-portal keeps the answers (Access's
  camera, microphone, location and background, screenshots, the
  wallpaper, notifications, screen shares started again without asking) in
  its permission store (`org.freedesktop.impl.portal.PermissionStore`).
  The shell reads it from login and hears its `Changed` signal, dating each
  grant when it first sees it (`src/privacy/`;
  `$XDG_STATE_HOME/dashi/privacy/seen.json`), and Settings › Privacy &
  Security lists the grants per app with the agents' kept answers and
  `screenSharing.clients`, each taken back on its own (`DeletePermission`).
  The Access sheet's button opens it there, over the links socket
  (`src/shared/links/open-link.ts`).

## Screens and the power source

The compositor runs what it is told; which modes the screens run, and what
changes when the laptop is unplugged, is the shell's.

- **The arrangement** (`src/display-config/`): where each screen sits, what it
  runs and which is the main display are saved per set of connected monitors
  (`~/.config/dashi/displays.json`) and put back when that set is plugged in,
  at login, and when the lid opens or shuts. A new resolution, rotation, or a
  screen turned off is a trial: "Keep these settings?", and without a yes in
  15 seconds the old arrangement comes back.
- **Automatic refresh rate** (`src/display-config/auto-refresh.ts`, the
  decision in `refresh-policy.ts`): the default on a built-in screen that has
  a lower rate at the size it runs. Plugged in it runs its top rate; on
  battery the rate at that size nearest 60 Hz that is not under 59 (60 over
  59.94 when it has both, 59.94 when that is all it has). Only the rate
  changes, never the size or the scale; external screens are never changed.
  It sets the rate at login, when the power source changes and has held for
  5 seconds (so a loose charger doesn't flicker the screen), when Automatic is
  turned on, and after the arrangement is put back. Picking a rate in
  Displays turns it off for that screen (settings.json
  `displays.<name>.refresh: "fixed"`; no key is Automatic). A mode set any
  other way for the session (Displays' resolution, an agent's
  `set_display_mode`) is kept until the power source next changes, and then
  Automatic picks again. Nothing is set while the screens are blanked or the
  session is locked; the change waits until they are back. Its changes are
  saved with the arrangement, so putting the arrangement back doesn't undo
  them.
- **The graphics card** (`src/graphics/policy.ts`): Automatic uses the
  built-in graphics on battery, so the card sleeps, and the card plugged in.
- **The power mode** (`src/power/modes/`): one recipe per mode, a column for
  plugged in and one for battery (`docs/hardware.md`).

Settings › Battery & Power's "On battery" group names what Dashi lowers when
unplugged, the graphics card and the refresh rate, one row each, with a
button to the pane where each is chosen.

## Sound

The shell talks to PipeWire through PipeWire's and WirePlumber's own tools,
separate MIT programs, with structured arguments only; it links nothing.

- **The outputs, inputs and their volumes** (`src/sound/backend.ts`,
  `levels.ts`): `pw-dump` (or `wpctl status`) lists them, `wpctl
  set-default`, `set-volume -l 1.0` and `set-mute` change them. Nothing
  polls: the pages, Control Center's slider and the menu bar's speaker
  (`src/system/store.ts`) follow the session's `pw-dump --monitor` (below),
  so an output added or a volume changed elsewhere shows at once. For a
  moment after a slider sets a volume, only a word that agrees is shown
  (`src/system/volume-follow.ts`). Only where `pw-dump` is missing are the
  pages and the speaker read every 3 s.
- **The apps' sound** (`src/sound/apps/`): one `pw-dump --monitor` for the
  session (`watch.ts`, `pipewireWatch`, shared by everything above), restarted after 1, 2, then 5 s if it exits. It prints
  every object once, then only the objects that change, whole, so the shell
  keeps a map by id (`graph-map.ts`; a metadata update lists only the
  entries that changed, so those are merged, and since one taken away isn't
  listed, that object is read again with `pw-dump <id>`) and parses streams from it
  (`streams.ts`: a stream's client, its links to a device, its Props, the
  "default" metadata's `target.object`). Streams are named as the Dock
  names apps (`identity.ts`, on `src/shared/processes/`): a Flatpak by its portal
  id, else the client's process (the socket's pid for a native client, the
  claimed pid for a Pulse one) and its parents, by itself or by its window;
  else its `application.name`. An app no desktop entry names gets the icon
  its stream names (`application.icon_name`) from the icon theme. Settings'
  search finds each app by name, at its row in Sound's Apps card. Dashi's own
  streams (the level meters, the recorder, event sounds) are not rows. One
  row per app, its streams the row's parts, and one row per app that
  records (`rows.ts`). A change to an app is `wpctl set-volume`/`set-mute`
  on each of its streams, to a stream on it alone, and
  `pw-metadata <id> target.object <serial> Spa:Id` sends an app's streams
  to an output, or has them record from an input (`commands.ts`).
  **WirePlumber remembers; Dashi keeps no table.** Its stream state keys an
  app by `application.id`, else `application.name`, else `media.name`, and
  gives what it stored to the app's next stream, after a restart or a new
  login: the volume and mute whenever they change, and the target only when
  `target.object` holds the device's object.serial (it stores the device's
  node.name; a target written as a node.name is carried out but forgotten).
  What it can't do: remember two streams of one app apart (they share the
  app's key, so the last one changed wins), or bring an app back to a
  device that was away when the app started until its next stream. The
  store (`store.ts`) feeds Control Center's Sound page (the short list),
  Settings › Sound (the full mixer), the menu bar's microphone indicator
  and agents (`get_sound`, `set_app_volume`, `set_app_input`). On a
  development run the host is read and never written: changes stay in
  memory, Control Center's volume slider included.
- **The mixer's meters** (`src/sound/stream-meters.ts`, `meter.ts`): a live
  level per app and, when its row is open, per stream. Each is a
  `pw-record` pointed at one node by its object.serial (`--target`), read
  as 8 kHz mono for its loudness and dropped: an app's stream itself when
  it plays; for an app that records, the device it records from (a
  recording stream has nothing to listen to). The recorder is told never
  to fall back or reconnect, so without its target it ends: a meter for an
  app's sound can never end up on the microphone. It is marked a monitor
  and kept out of WirePlumber's memory. A meter runs only while a row on
  screen listens to it; rows on one node share one; 16 run at most. A
  development run's meters move by themselves.

## Screenshots

A person's capture is the shell's (`src/screenshots/`); the compositor holds
the screen and writes the file. ⇧❖4 (and Area or Window in ⇧❖5) asks dashi-comp
to `freeze`: every screen and every window, whole, is kept as it is, and the
compositor draws that still, with the live overlays and the pointer over it,
until the shell lets go (`thaw`) or the hold ends by itself (its time, the
lock, a change of screens, the shell gone: the `thawed` event). The shell's
selection runs over the still and takes what it chose from it (`capture
{frozen}`), so an open menu or a hover stays in the picture. ⇧❖3 takes every
screen from one hold too. Each capture is copied to the clipboard as it is
saved, and the capture card (`src/screenshots/card/`) shows it in the corner;
the card's own surface (`dashi.capture-card`) is left out of every hold, so it
is never in a capture. An agent's capture (`dashi-mcp`) does not hold the
screen and brings no card. docs/compositor-ipc.md has the requests;
decisions.md D1520 to D1529.

## Channels

| Between | Channel | Doc |
| --- | --- | --- |
| greeter ↔ greetd | `$GREETD_SOCK`, length-prefixed JSON (greetd-ipc(7)) | `packages/greeter/src/greetd/` |
| shell ↔ dashi-comp | `$XDG_RUNTIME_DIR/dashi-comp.sock`, newline JSON | `docs/compositor-ipc.md` |
| shell/apps ↔ Metal host | mirin's element-tree protocol over the host's pipes | `../mirin/docs/metal.md` |
| Metal host ↔ dashi-comp | Wayland (xdg-shell for windows, layer-shell for shell surfaces) | |
| app ↔ shell, menus | `$XDG_RUNTIME_DIR/dashi-menus.sock` | `src/shared/app-menus/protocol.ts` |
| applet ↔ shell, menu bar extras | `$XDG_RUNTIME_DIR/dashi-applets.sock` (an installed applet: `dashi-applets/<id>/applets.sock`), newline JSON | `docs/applets.md` |
| tray icon ↔ shell | D-Bus session bus: StatusNotifierWatcher/Item, dbusmenu | `src/tray/` |
| app ↔ shell, "Show in folder" | D-Bus session bus: `org.freedesktop.FileManager1` (ShowFolders, ShowItems, ShowItemProperties), answered with Files windows | `src/file-manager.ts` |
| agent ↔ shell | `$XDG_RUNTIME_DIR/dashi-mcp.sock` | `src/agents/` |
| `dashi://` link → shell | `$XDG_RUNTIME_DIR/dashi-links.sock`, one JSON line each way, from `dashi-open` (the `x-scheme-handler/dashi` entry) | `docs/actions.md` |
| share picker ↔ shell | `$XDG_RUNTIME_DIR/dashi-share.sock`, one JSON line each way | `src/share-picker/protocol.ts` |
| app → TV's shell, what the remote's touch is for | `$XDG_RUNTIME_DIR/dashi-tv.sock` (0600; on a TV only), one JSON line per change, held while connected; the peer is checked against the windows' processes | `docs/tv/design.md`, "The remote"; `src/television/lib/app-touch.ts` |
| shell → permission store | D-Bus session bus: `org.freedesktop.impl.portal.PermissionStore` (Lookup, List, DeletePermission; `Changed`) | `src/privacy/` |
| shell → screen recorder | wf-recorder, spawned while recording (⇧❖5, `record_screen`); allowed screencopy only then (`screencopy-clients`) | `src/recorder/` |
| PAM, bridge, shell ↔ vault | `/run/dashi-secretd/socket`, newline JSON; callers checked by uid and cgroup | `docs/secrets.md` |
| shell → PIN, automatic sign-in | `pkexec dashi-signin`, a PIN on stdin; `dashi-signin status` as JSON | `docs/signin.md` |
| the TV's shell ↔ the house | `/run/dashi-home/home.sock`, newline JSON: the whole picture out, a tile's id in; anyone on this computer | `packages/home/src/protocol.ts` |
| dashi-remote → the compositor | a uinput keyboard, "Dashi Remote", and a trackpad, "Dashi Remote Trackpad", read by libinput as any other | `crates/dashi-remote/src/buttons.rs`, `pad.rs` |
| the TV's shell → dashi-remote | `/run/dashi-remote/touch.sock`: a line, `pointer`, `steps` or `nothing`, that holds while the connection does | `crates/dashi-remote/src/asked.rs` |
| Library ↔ dashi-play | dashi-play's stdin and stdout, newline JSON (requests in, events out); its pictures on a socket of its own in `$XDG_RUNTIME_DIR`, mirin's embed protocol, read by the Metal host | `docs/play.md` |
| shell ↔ voice | `$XDG_RUNTIME_DIR/dashi-voice.sock`, newline JSON (requests, replies, events); callers checked by uid and cgroup | `docs/voice.md` |
| app ↔ vault | D-Bus session bus: `org.freedesktop.secrets`, `org.freedesktop.impl.portal.Secret` (dashi-secret-bridge) | `docs/secrets.md` |
| dashi-agent ↔ shell, token proxy | `$XDG_RUNTIME_DIR/dashi-tokens.sock`, one JSON line each way, held while the agent runs; then the sandbox's CONNECTs on its own `proxy.sock` | `docs/secrets.md` |
| shell ↔ system | D-Bus (NetworkManager, BlueZ, logind, UPower, polkit, portals) | `src/shared/dbus/` |
| shell/applets ↔ dashi-hardware | D-Bus system bus: `dev.dashi.Hardware1` (polkit per method); the shell decides the mode, the helper writes | `docs/hardware.md`, `src/laptop/`, `src/power/modes/` |
| shell ↔ cardwire | D-Bus system bus: `org.opengamingcollective.cardwire` (packaged as dashi-graphics); the shell decides the graphics policy | `docs/hardware.md` (cardwire), `src/graphics/` |
| shell ↔ tuned-ppd | D-Bus system bus, the power-profiles API, on the shell's one kept system-bus connection (`src/system/system-bus.ts`) | `src/system/profiles.ts` |
| kernel log → shell | `journalctl -k -b 0 -f -o json`, followed for a graphics card falling off the bus (Xid 79, pciehp Link Down on its port) | `src/graphics/lost-card.ts` |
| xdg-desktop-portal → dashi-portal | D-Bus session bus: `org.freedesktop.impl.portal.*` at `/org/freedesktop/portal/desktop` | `apps/portal/` |
| dashi-portal → shell | D-Bus session bus: `dev.dashi.Shell.Portal1` at `/dev/dashi/Shell` (holds, sheets, the Dock) | `src/shared/portal-host/protocol.ts` |
| app → shell, keep awake | D-Bus session bus: `org.freedesktop.ScreenSaver` (Inhibit, UnInhibit) | `src/inhibit/screensaver.ts` |
| program → shell, actions | D-Bus session bus: `dev.dashi.Shell.Actions1` at `/dev/dashi/Shell` (List, Describe, Run; a link's consent) | `docs/actions.md`, `src/actions/dbus.ts` |
| shell → GNOME search providers | D-Bus session bus: `org.gnome.Shell.SearchProvider2`, read as the launcher's slow sources (results only) | `src/search-providers/` |

## Installed Layout

| Path | From |
| --- | --- |
| `/usr/bin/dashi-session`, `/usr/bin/dashi-mcp`, `/usr/bin/dashi-agent`, `/usr/bin/dashi-dialog`, `/usr/bin/dashi-open`, `/usr/bin/dashi-share-picker`, `/usr/bin/dashi-portal`, `/usr/bin/dashi-greeter` | `session/` |
| `/etc/xdg/xdg-desktop-portal-wlr/Dashi` | `session/xdg-desktop-portal-wlr.conf` |
| `/usr/share/xdg-desktop-portal/portals/dashi.portal`, `/usr/share/xdg-desktop-portal/dashi-portals.conf` | `session/` |
| `/usr/share/dbus-1/services/org.freedesktop.impl.portal.desktop.dashi.service`, `/usr/lib/systemd/user/dashi-portal.service` | `session/` |
| `/usr/libexec/dashi/dashi-secretd`, `dashi-secretd-pam`, `dashi-secret-bridge` | `crates/dashi-secretd` |
| `/usr/libexec/dashi/dashi-voice`, `/usr/lib/systemd/user/dashi-voice.socket`, `dashi-voice.service` | `crates/dashi-voice`, `spin/dashi-voice/` |
| `/usr/libexec/dashi/dashi-signin`, `dashi-pin-pam`, `dashi-pam-wire`, `/var/lib/dashi-signin/` | `crates/dashi-signin`, `spin/dashi-signin/` |
| `/usr/libexec/dashi/dashi-remote` | `crates/dashi-remote` |
| `/usr/libexec/dashi/dashi-play` | `crates/dashi-play` |
| `/usr/share/dashi/tv`, `/usr/lib/systemd/system/dashi-home.service` | `spin/rpm/dashi-tv.spec`, `spin/dashi-tv/` |
| `/usr/share/dashi/greeter/` | `packages/greeter` (with its `node_modules`) |
| `/etc/greetd/config.toml` | `spin/dashi-greeter/` |
| `/usr/bin/dashi-comp` | `crates/dashi-comp` |
| `/usr/libexec/dashi/dashi-hardware`, `/usr/share/dashi/models/` | `crates/dashi-hardware`, `data/models/` |
| `/usr/share/dashi/shell/` | `packages/shell` (with its `node_modules`, `@dashi/ui` included) |
| `/usr/libexec/dashi/mirin-metal-host` | `../mirin/crates/mirin-metal` |
| `/usr/libexec/dashi/bin/bun` | `dashi-bun` |
| everything else | `spin/<package>/` |
