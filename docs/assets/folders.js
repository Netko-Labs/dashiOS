// A hand-written map of the tracked directories at 7561a560. A trailing + adds the module's private lib/.
const folderMap = new Map();
function group(parent, entries) {
  for (const entry of entries.trim().split(/\s*\|\s*|\n/)) {
    const split = entry.indexOf(" ");
    const name = entry.slice(0, split);
    const path = [parent, name.replace(/\+$/, "")].filter(Boolean).join("/");
    folderMap.set(path, entry.slice(split + 1));
    if (name.endsWith("+")) folderMap.set(`${path}/lib`, `Private implementation of ${path.split("/").at(-1)}. Import its public module from outside.`);
  }
}

group(
  "",
  `
crates Native Rust engines and services. The compositor draws and routes input. Shell policy lives in packages.
packages Bun workspaces for desktop policy, native apps, login, the UI kit, applet SDK and input validation.
session Installed launchers, session targets, MIME defaults and portal registration connect Fedora to Dashi.
spin RPM recipes, live image and package payloads. The nested paths mirror the installed filesystem.
data Hardware model definitions and captured devices let tests run without the original machine.
site Public tour, recordings and wishlist assets. Wrangler serves this directory, so keep private material out.
docs Process maps, interfaces, design rules and illustrated guides. Start at index.html.
scripts CI checks, developer utilities, benchmarks and the website’s Worker, preview and database migrations.
tools Only the check-repo executable lives here. Move it alongside the checks that call it.
test Shared test isolation, clock cleanup and Rust ↔ TypeScript IPC examples. Package tests stay beside their owners.
vm Boot, drive and capture a disposable Fedora desktop without touching the host session.
tasks Two historical notes. Keep the useful lessons and history links in docs. Washi tracks current work.
.githooks Local pre-push checks catch rule violations before publishing a branch.
.github GitHub automation that verifies the repository on a clean runner.
`,
);
group(".github", "workflows check.yml runs the Fedora checks and selects the matching mirin revision.");
group(
  "docs",
  "assets Offline styles and interactions for the guides.|cleanroom Independent protocol facts used to implement compatible hardware behavior.|specs KDE decoration wire facts. Group these with the other clean-room work.|examples Working SDK examples.|examples/moon-widget Example widget applet and manifest.|examples/moon-widget/assets Resources packaged with the example.|examples/moon-widget/assets/widgets Widget tree consumed by the shell.",
);
group(
  "scripts",
  "lists Shrink-only baselines for hard-rule checks.|lists/h21 Design scales by workstream.|lists/h21b Untokenized measurements by workstream.|lists/h22 Controls outside the kit.|lists/h23 Palette violations.|site-migrations D1 schema for wishlist signups.|test Tests for checkers, site endpoints and benchmarks.",
);
group(
  "site",
  "art Wallpaper stills, loops and illustrations.|films Desktop workflow recordings and posters.|fonts Local web typography.|icons App and brand artwork for the tour.|screens Real desktop captures.|voice English and Spanish demo recordings.",
);
group("test", "fixtures Shared examples used across packages.|fixtures/ipc Golden events and requests keep Rust and TypeScript in agreement.");
group(
  "crates",
  `
dashi-comp Wayland compositor. Handles rendering, input and the shell’s typed requests.
dashi-hardware Privileged helper for fans, power limits, displays, mice and firmware.
dashi-icons Build-time conversion from Dashi icon sources to theme assets.
dashi-secretd Vault, PAM helper and Secret Service bridge isolate secrets from clients.
dashi-term Terminal engine using libghostty-vt. Has its own Cargo workspace and lockfile.
dashi-voice On-device speech recognition and speech synthesis over a user socket.
`,
);
for (const name of "comp hardware icons secretd term voice".split(" ")) group(`crates/dashi-${name}`, `src Rust implementation of dashi-${name}.`);
group(
  "crates/dashi-comp",
  `
protocols Wayland XML definitions and wire compatibility notes shared with mirin.
tests Integration tests for the compositor.|tests/fixtures Offline media used by rendering tests.|tests/headless Tests without a physical display.
tests/lock Lock-screen isolation cases.|tests/support Launch and drive a test compositor.|tests/support/client Simulated Wayland client.|tests/support/shell_client Test shell speaking compositor IPC.
`,
);
group(
  "crates/dashi-comp/src",
  `
backend Display and input backends.|backend/udev Physical GPUs, seats and displays.|backend/udev/lifecycle Start, suspend and resume devices.|backend/udev/planes Assign scanout planes.
handlers Dispatch Wayland requests.|input Route pointer and keyboard events.|input/smoothing Smooth pointer motion.
ipc Shell connection and message handling.|ipc/methods Implement typed requests.|ipc/protocol Wire types that define the IPC contract.
keys Keyboard state and delivery.|keys/held Track pressed keys.|keys/keymap Interpret keyboard layouts.|keys/keymap/tests Layout regression cases.|keys/type_plan Plan synthetic keystrokes.
outputs Monitor geometry, modes and scale.|protocols Wayland protocol implementations.|protocols/image_capture Image capture sessions.|protocols/screencopy Copy screen frames for approved clients.|protocols/xdg_foreign Parent windows across clients.
render Compose the desktop frame.|render/cursor Cursor layers.|render/depth Window depth and shadow rendering.|render/depth/element Depth render elements.|render/depth/geometry Shapes for shadows and rings.
render/frozen Retain frames across transitions.|render/glass Glass effects.|render/mask Clip content to shapes.|render/rounded Rounded corners.|render/scene Assemble visible layers.|render/scene/ghost Temporary previews in the scene.
render/thumbnails Scaled window previews.|render/titlebar Compositor-drawn window chrome.|render/windows Draw window surfaces.
session Wayland session plumbing.|state Shared compositor state.|wallpaper Static and live backgrounds.|wm Execute window operations requested by the shell.
wm/actions Apply window actions.|wm/grabs Track interactive moves and resizes.|wm/grabs/resize_grab Apply a drag to the window bounds.|wm/overview Window overview state.|wm/spaces Desktop membership.|wm/windows Window lifecycle and geometry.|xwayland Support X11 clients.
`,
);
group(
  "crates/dashi-hardware/src",
  `
ddc External monitor controls over DDC/CI.|knobs Read and apply hardware controls.|machine Detect this machine’s capabilities.|mice Logitech HID++ devices.|mice/worker Run mouse I/O away from service requests.
model Parse hardware profiles.|serve Expose hardware functions on D-Bus.|serve/curve Guard CPU tuning trials and resets.|slash ASUS lid lighting.|slash/vectors Packet examples for lighting tests.|smu AMD power and tuning interface.|smu/smn Low-level register access.
`,
);
group(
  "crates/dashi-secretd",
  `
src/bin Executable entry points.|src/bridge Secret Service compatibility.|src/daemon Serve vault requests.|src/daemon/tests Service regression cases.|src/daemon/tokens Limit access to saved tokens.
src/fido Passkey support.|src/fido/ctap2 Authenticator protocol.|src/vault Encrypted storage.|src/vault/item Individual vault records.|tests Integration tests across vault processes.
`,
);
group(
  "crates/dashi-term/src",
  "frame Screen contents for rendering.|marks Shell integration markers.|protocol Terminal client messages.|pty Child shell and pseudo-terminal I/O.|vt Interpret terminal sequences.",
);
group(
  "crates/dashi-voice/src",
  `
audio Capture and play sound.|cli Command-line control.|engine Speech engine adapters.|engine/kokoro Synthesize speech.|engine/whisper Transcribe speech.|models Locate and manage model files.
protocol Socket message definitions.|service Speech session lifecycle.|service/tests Service behavior checks.|tongue Identify spoken language.
`,
);
group(
  "packages",
  `
applet Public SDK and command-line tools for third-party applets.
dashi-ui Dashi’s controls, tokens and interaction styles. Only this package imports metal-ui.
greeter Login screen that talks to greetd before the session starts.
shape Shared parsers that turn external data into checked values and schemas.
shell Session supervisor, desktop policy, native app surfaces and agent integration.
`,
);
for (const name of "applet dashi-ui greeter shape shell".split(" "))
  group(`packages/${name}`, `src Source modules for ${name}.|test Unit and integration tests for ${name}.`);
group(
  "packages/applet",
  "src/cli+ Applet development commands.|src/launcher+ Build extension views.|src/signing Package signatures.|src/view Applet view trees.|test/fixtures Example SDK input.|test/fixtures/example-github Sample GitHub extension.|test/support SDK test helpers.",
);
group(
  "packages/dashi-ui",
  "src/panel Compact panel controls.|src/sign-in Shared login and lock UI.|src/theme+ Design tokens and palettes.|src/theme/accent Accent color roles.|test/support Headless UI test helpers.",
);
group("packages/greeter/src", "greetd+ Exchange authentication messages with the login daemon.");
const shell = "packages/shell";
group(
  shell,
  `
apps First-party apps use the app kit and shared services. Each app owns its private code.
bench Shell performance measurements.|bin Executable helpers and service entry points.
browser-extension Helium integration for authorized web tasks.|browser-extension/src Extension runtime.|browser-extension/src/background Browser-side message routing.|browser-extension/src/content Read and interact with the document.|browser-extension/src/page Code that runs in the page context.
extensions Bundled Launcher extensions.|extensions/emoji+ Emoji search and insertion.|extensions/github+ GitHub views and commands.
icons Editable icon bundles consumed by dashi-icons and the desktop.
wallpapers Desktop background collection.|wallpapers/src Wallpaper source artwork and scenes.|wallpapers/src/scenes Individual wallpaper compositions.
test/fixtures Recorded and synthetic inputs.|test/fixtures/ask Model replies for Launcher tests.|test/fixtures/dictation-rewrite Dictation evaluation examples.|test/fixtures/dictation-rewrite/held-out Unseen cases for measuring correction quality.
test/fixtures/handoff Recorded and simulated agent streams.|test/fixtures/sign-in-site Local sign-in test pages.|test/fixtures/window-tree Examples of accessible window structure.|test/support Shared shell test harnesses.|test/support/rewrite-eval Dictation scoring tools.
`,
);
for (const icon of "activity-monitor agents browser calculator calendar claude-code codex components editor emoji files generic github help installer keep-awake notes opencode preview screenshot settings setup store terminal timer trash-full trash voice".split(
  " ",
)) {
  group(shell, `icons/${icon}.dashicon Source layers and metadata for the ${icon} icon.`);
}
group(
  `${shell}/apps`,
  `
activity-monitor+ Process and energy usage.|calculator+ Expression evaluation and history.|calendar+ Events, reminders and calendar views.|calendar/lib/grid Calendar grid layout and input.|calendar/lib/sheets Event editing sheets.
components+ UI kit gallery.|components/lib/exhibits Examples of control states.|dialog+ Native dialogs invoked from scripts.|editor+ Text editing and document versions.|files+ Filesystem browsing and operations.|installer+ Live image installation flow.
kit+ Startup and window services shared by apps. Depends on shared shell code.|notes+ Notes, editing and organization.
portal+ Desktop portal dialogs.|portal/lib/app-chooser Choose a handler.|portal/lib/file-chooser Select files for another app.|portal/lib/print Print requests.|portal/lib/ui Common portal presentation.
preview+ Image and PDF viewer.|preview/lib/pdf PDF document operations.|software+ Packages app for software and extensions.|software/lib/applets Manage installed applets.
terminal+ Native terminal tabs and views.|terminal/integration Shell startup hooks.|terminal/integration/bash Bash hooks.|terminal/integration/fish Fish hooks.|terminal/integration/fish/vendor_conf.d Fish startup snippets.|terminal/integration/zsh Zsh hooks.
`,
);
for (const app of "activity-monitor calendar editor files notes preview terminal".split(" "))
  group(`${shell}/apps/${app}/lib`, `views Native views of ${app}.`);
for (const app of "activity-monitor calendar notes preview terminal".split(" "))
  group(`${shell}/apps/${app}/lib`, `hooks React state and lifecycle helpers for ${app}.`);
group(
  `${shell}/src`,
  `
accounts+ Manage local user accounts.|actions+ Register dashi:// commands.|actions/lib/sources Collect commands from desktop services.
agent-sheets+ Consent and question sheets.|agents-panel+ Inspect running agent tasks.|agents Agent tools, permissions and execution.
agents/alone Time-limited unattended grants.|agents/ask+ Launcher answerers, Fireworks Nexus model choices and plans.|agents/ask/harness+ Run Claude Code, Codex and OpenCode in the sandbox.|agents/assistant+ Typed and spoken conversation loop.
agents/atspi Accessibility bridge.|agents/desktop+ Native and browser actions for agents.|agents/handoff+ Delegate background tasks to a harness.|agents/lib Private agent runtime.|agents/lib/run Track executions.|agents/lib/session Enforce session policy and tool limits.
agents/secrets+ Request vault actions without exposing credentials.|agents/tokens+ Provider token access.|agents/tools+ Tool registry and schemas.|agents/window-tree+ Inspect native window structure.
app-menus+ Receive commands from focused apps.|appearance+ Apply theme and appearance changes.|applet-store Applet catalog access.|applets+ Host applet connections and popovers.|arrange+ Window layout policy.
battery+ Battery menu and controls.|bluetooth+ Device pairing and status.|boot+ Wire services together at startup.|browser Helium extension connection.|calendar+ Event feed and reminders.|capsule+ Present live activity and voice controls.
clipboard+ Clipboard history and paste.|compositor+ Typed client for dashi-comp.|compositor/lib/methods Request implementations behind the client.|control-center+ Quick settings and panels.|dictation+ Speech-to-text input flow.
display-config+ Screen configuration and persistence.|dock+ Pinned and running apps.|extensions Launcher extension integration.|extras Optional software installation.|force-quit+ Stop unresponsive apps.
gpu Select graphics devices for app launches.|graphics+ GPU switching and recovery.|hardware Client for the hardware helper.|inhibit Track requests to prevent idle actions.|keepawake+ User-controlled wake locks.|keymap Shortcuts and bindings.|laptop+ Laptop-specific controls.
launcher+ Search, rank and invoke commands.|launcher/lib/agents Agent actions in search.|launcher/lib/answers Instant calculations and conversions.|launcher/lib/talk Conversation UI.|launcher/ranking+ Rank results using local history.
lock+ Session lock and unlock.|menubar+ Status items in the top bar.|menus+ Desktop and application menus.|mouse+ Pointer and device controls.|network+ Connection status and network choices.|notifications+ Receive and present notices.
overview+ Switch between visible windows.|persona+ Assistant character and voice preferences.|polkit+ Authorization prompts.|portal-host Attach portal sheets to the right window.|power+ Session power actions.|power/modes Power profile selection.
privacy+ Per-app grants and access history.|recorder+ Screen recording workflow.|region+ Regional formats and preferences.|rewrite+ Correct dictated text under a time limit.|screen-capture Capture screen contents.|screenshots+ Screenshot workflow.|screenshots/card+ Review a capture.
search-providers+ Query external search sources.|session+ Start and supervise session processes.|settings Persistent preferences, defaults and schema.|settings-app+ Settings window and editing flows.|settings-app/lib/accent Accent selection.|settings-app/lib/changes Change history and undo.|settings-app/lib/panes Settings page views.|settings-app/registry+ Searchable settings definitions.
setup+ First-run assistant.|setup/lib/extras Optional setup packages.|setup/lib/pages Steps of the setup assistant.|share-picker+ Choose where to send content.|shared Common services used by multiple shell modules or apps.
software Package management integration.|sound+ Audio routing and volume.|sound/apps+ Per-app sound controls.|spaces+ Virtual desktop management.|switcher Switch between applications.|system+ System state and device controls.|tally+ Prioritize live activities and questions.|tray+ StatusNotifier tray items.
voice+ Connect to the local speech service.|wallpaper+ Background selection and settings.|wallpaper/live Live wallpaper playback.|widgets+ Widget hosting and layout.|widgets/lib/sources Widget data sources.|widgets/lib/views Widget presentation.|wifi+ Wireless connection controls.
`,
);
group(
  `${shell}/src/shared`,
  `
accounts Account data for multiple surfaces.|app-entries Read desktop launchers.|app-menus Exchange menu descriptions.|appearance Share theme preferences.|applet-store Catalog types and helpers.|apps Built-in app identities and defaults.
calendar+ Event storage and recurrence logic.|cards Reusable settings groups.|clipboard Shared clipboard access.|control-center Quick-setting definitions.|dbus+ Connect to Linux services.|extension-settings+ Extension preference storage.|face Animate Dashi’s expression.
file-browser+ Common browser for Files and file pickers.|file-browser/lib/chooser Selection and save dialogs.|file-browser/lib/marquee Drag selection.|file-browser/lib/omnibox Location and search input.|file-browser/lib/operations File actions.|file-browser/lib/store Browser state.|file-browser/lib/views Folder and file views.
files+ Filesystem operations and agent access.|files/chooser File picker client.|fs Filesystem helpers.|glass Surface materials.|icons+ Icon lookup and rendering.|inks Widget glyphs and colors.|io Stream and text readers.
links Open Dashi links.|locale Language and region helpers.|logind System login manager integration.|machine Machine details for About.|markdown Display formatted text.|metal Native surface helpers.|notes+ Shared notes data.
pill Voice, dictation and persona messages.|portal-host Portal parent-window protocol.|portal Desktop portal client helpers.|processes+ Process sampling and grouping.|session-power Session power requests.|session-state Session status.|settings Shared preference access.|software+ Software sources and package operations.|sounds Sound effects.|time Date and time formatting.
`,
);
group(
  "data",
  `
models Hardware profiles and the schema they must satisfy.|fixtures Captured device trees for repeatable tests.
fixtures/ga403wr ASUS G14 laptop sysfs snapshot.|fixtures/mx-master-3s Bluetooth mouse capture.|fixtures/xg27jceg USB-C monitor capture.
`,
);
const laptop = "data/fixtures/ga403wr";
group(
  laptop,
  `
bus Discover devices by bus.|bus/pci Graphics and PCI bus data.|bus/pci/devices Captured PCI functions.|bus/usb USB controller and peripheral data.|bus/usb/devices Captured USB devices.
class Device discovery by kernel class.|class/dmi Machine identity.|class/dmi/id Model and board identifiers.|class/firmware-attributes Firmware settings exposed by Linux.|class/firmware-attributes/asus-armoury ASUS firmware driver.|class/firmware-attributes/asus-armoury/attributes Available tuning controls.
class/hidraw Raw HID endpoints.|class/hidraw/hidraw5 Laptop HID interface.|class/hidraw/hidraw5/device Device identity for HID tests.|class/hwmon Sensor and fan control devices.|class/leds Lighting devices.|class/leds/asus::kbd_backlight Keyboard brightness.
class/platform-profile Firmware power modes.|class/platform-profile/platform-profile-0 First platform profile interface.|class/platform-profile/platform-profile-1 Second platform profile interface.|class/power_supply Power sources.|class/power_supply/ACAD AC adapter status.|class/power_supply/BAT1 Battery status and charge limits.
devices Hardware topology.|devices/system System devices.|devices/system/cpu Processor discovery.|devices/system/cpu/amd_pstate AMD performance states.|devices/system/cpu/cpufreq CPU frequency policy.
firmware Firmware capabilities.|firmware/acpi Platform profile choices.|kernel Kernel state.|kernel/security Lockdown and active security modules.
`,
);
for (const address of ["00:00.0", "64:00.0", "65:00.0"]) group(laptop, `bus/pci/devices/0000:${address} PCI identity at ${address} for device discovery.`);
for (const usb of "1-1 3-2 3-3 3-4 usb1 usb2 usb3 usb4 usb5 usb6 usb7 usb8".split(" "))
  group(laptop, `bus/usb/devices/${usb} USB identity for ${usb} in the captured bus.`);
for (const key of "boot_sound charge_mode dgpu_disable gpu_mux_mode nv_base_tgp nv_dynamic_boost nv_temp_target nv_tgp panel_overdrive ppt_pl1_spl ppt_pl2_sppt ppt_pl3_fppt".split(
  " ",
)) {
  group(laptop, `class/firmware-attributes/asus-armoury/attributes/${key} Firmware values for ${key.replaceAll("_", " ")}.`);
}
for (let i = 0; i < 12; i++) group(laptop, `class/hwmon/hwmon${i} Sensor driver ${i} and the readings or controls it exposes.`);
for (const n of [1, 2]) group(laptop, `class/power_supply/ucsi-source-psy-USBC000:00${n} USB-C power source ${n}.`);
for (let i = 0; i < 24; i++)
  group(
    `${laptop}/devices/system/cpu`,
    `cpu${i} Logical CPU ${i}.|cpu${i}/cpufreq Frequency settings for CPU ${i}.|cpu${i}/topology Core membership of CPU ${i}.`,
  );
group(
  "data/fixtures/mx-master-3s",
  "class Device class lookup.|class/hidraw HID interface list.|class/hidraw/hidraw4 Bluetooth mouse endpoint.|class/hidraw/hidraw4/device Mouse identity and synthetic report descriptor.|dashi-hidpp Recorded HID++ exchanges.",
);
group(
  "data/fixtures/xg27jceg",
  "class Display class lookup.|class/drm Display connectors.|class/drm/card1-DP-2 External display.|class/drm/card1-DP-2/i2c-15 Monitor control bus.|class/drm/card1-eDP-1 Built-in panel for comparison.|class/drm/card1-eDP-1/i2c-3 Internal display bus.|dashi-ddc Monitor capabilities and control replies.",
);
group(
  "spin",
  `
image Kickstart recipe for the live system.|rpm Spec files define package boundaries, builds and dependencies.
dashi Shell package and its notices.|dashi-bun Private Bun runtime.|dashi-comp Compositor package.|dashi-gaming Gaming system tuning.|dashi-greeter Login service configuration.
dashi-hardware Hardware service, permissions and power profiles.|dashi-helium Browser defaults and native messaging.|dashi-kernel Kernel selection and boot hooks.|dashi-live Live desktop and installation helpers.
dashi-llama Local text model runtime.|dashi-logos Distribution artwork and boot theme.|dashi-nvidia NVIDIA driver configuration.|dashi-release Distribution identity, repositories and defaults.
dashi-secretd Vault service, device access and authentication policies.|dashi-term Terminal engine package.|dashi-voice Speech service startup.|mirin-metal-host Native UI host package.
`,
);
// Expand the install paths shared across RPM payloads. The parent package owns each leaf.
const installPaths = new Map();
for (const entry of "etc System configuration|usr Distribution files|lib System integrations|libexec Internal helpers|share Shared assets and metadata|licenses License notices|systemd Unit definitions and defaults|system System services|user Per-user services|system-preset System unit defaults|user-preset User unit defaults|polkit-1 Authorization policy|actions Privileged action definitions|dbus-1 Bus configuration|system-services System bus activation|system.d Bus access policy|services Session bus activation|modules-load.d Modules to load at startup|rules.d Device or permission rules|profiles Tuning profiles|tuned Power tuning|yum.repos.d RPM repositories|icons Icon resources|apps Application icons|dashi Dashi-specific files|pam Login integration|pki Signing material|zsh Shell integration|greetd Greeter startup|sysctl.d Kernel parameters|native-messaging-hosts Browser bridge registration|managed Managed browser settings|install.d Kernel installation hooks|conf.d Configuration fragments|sessions.d Live session startup|anaconda Installer settings|dracut.conf.d Initramfs configuration|modprobe.d Driver options|macros.d RPM build macros|user@.service.d User manager overrides|user.conf.d User session defaults|sysusers.d Service users|packages SELinux package policy|portals Portal backends|pixmaps Desktop images|themes Boot themes|hicolor Fallback icon theme|profile.d Installer profiles|copr.d COPR repositories|libdnf.conf.d Package manager settings|repos.d Repository settings".split(
  "|",
)) {
  const at = entry.indexOf(" ");
  installPaths.set(entry.slice(0, at), entry.slice(at + 1));
}
function payload(pkg, paths) {
  for (const path of paths.split(" ")) {
    let parent = `spin/${pkg}`;
    for (const part of path.split("/")) {
      const purpose = installPaths.get(part) ?? part.replaceAll("-", " ");
      parent += `/${part}`;
      folderMap.set(parent, `${purpose} for ${pkg}. Mirrors the RPM’s install path.`);
    }
  }
}
for (const pkg of "dashi dashi-bun dashi-comp dashi-hardware dashi-llama dashi-release dashi-secretd dashi-term dashi-voice mirin-metal-host".split(" "))
  payload(pkg, `usr/share/licenses/${pkg}`);
payload("dashi-gaming", "usr/lib/sysctl.d");
payload("dashi-greeter", "etc/greetd");
payload(
  "dashi-hardware",
  "etc/tuned usr/lib/modules-load.d usr/lib/systemd/system usr/lib/tuned/profiles/dashi-balanced usr/lib/tuned/profiles/dashi-performance usr/lib/tuned/profiles/dashi-powersave usr/share/dbus-1/system-services usr/share/dbus-1/system.d usr/share/polkit-1/actions",
);
payload("dashi-helium", "etc/chromium/native-messaging-hosts etc/chromium/policies/managed opt/helium");
payload(
  "dashi-kernel",
  "etc/dashi etc/yum.repos.d usr/lib/kernel/install.d usr/lib/modules-load.d usr/lib/systemd/system-preset usr/lib/systemd/system usr/libexec/dashi",
);
payload("dashi-live", "etc/anaconda/conf.d usr/libexec/dashi usr/libexec/livesys/sessions.d usr/share/dashi usr/share/polkit-1/actions");
payload(
  "dashi-logos",
  "usr/share/icons/hicolor/256x256/apps usr/share/icons/hicolor/48x48/apps usr/share/icons/hicolor/scalable/apps usr/share/pixmaps usr/share/plymouth/themes/dashi",
);
payload("dashi-nvidia", "usr/lib/dracut/dracut.conf.d usr/lib/modprobe.d");
payload(
  "dashi-release",
  "etc/anaconda/profile.d etc/dnf/plugins/copr.d etc/yum.repos.d usr/lib/rpm/macros.d usr/lib/systemd/system-preset usr/lib/systemd/system/user@.service.d usr/lib/systemd/user-preset usr/lib/systemd/user.conf.d usr/share/dashi/pki usr/share/dashi/zsh usr/share/dnf5/libdnf.conf.d usr/share/dnf5/repos.d",
);
payload(
  "dashi-secretd",
  "usr/lib/modules-load.d usr/lib/systemd/system usr/lib/systemd/user usr/lib/sysusers.d usr/lib/udev/rules.d usr/share/dashi/pam usr/share/dbus-1/services usr/share/polkit-1/rules.d usr/share/selinux/packages usr/share/xdg-desktop-portal/portals",
);
payload("dashi-voice", "usr/lib/systemd/user-preset usr/lib/systemd/user");
window.dashiFolders = folderMap;
