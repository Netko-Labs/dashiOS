/**
 * Dashi TV: the shell of a computer that is a television's (docs/tv/design.md; decisions.md D1708), in one process. It
 * is not the desktop with a screen in front: no menu bar, Dock, Spaces or launcher starts here. The home is the base,
 * an app covers the whole screen, and the remote's TV button comes back.
 *
 * What a session needs underneath is the desktop shell's own pieces (boot/): the settings, how things look, the screens,
 * power and the lock, the password sheet, notifications, the portal. The session supervisor runs this file instead of
 * src/main.tsx where the dashi-tv package is installed (session/lib/shell-entry.ts).
 */

import { hostname } from "node:os";
import { join } from "node:path";
import { connectHome } from "@dashi/home";
import { AppCatalog } from "../app-catalog.ts";
import { BluetoothStore } from "../bluetooth/index.ts";
// The boot files themselves: their index would load the whole desktop (docs/conventions.md, "Imports between modules").
import { startScreens } from "../boot/displays.ts";
import { startHolds } from "../boot/holds.ts";
import { startLook } from "../boot/look.ts";
import { startNotices, startSwitches } from "../boot/notices.ts";
import type { LateParts } from "../boot/parts.ts";
import { Late, Services } from "../boot/services.ts";
import { connectCompositor, guardProcess, installEntries, startStores } from "../boot/session.ts";
import { chooseRadios, startGuards, startSystemStores } from "../boot/system.ts";
import { radiosFor } from "../control-center/index.ts";
import { matchEntry, PinStore } from "../dock/index.ts";
import { launchEntry } from "../entries.ts";
import { RankingMemory } from "../launcher/ranking/index.ts";
import { fakeNetInfo, NetInfoStore, nmcliNetInfo } from "../network/index.ts";
import { keepOverlayHostWarm } from "../overlay.tsx";
import { pinState, sessionUser, signInTool, spawnTool } from "../shared/accounts/index.ts";
import { dockDefaults, resolvePinned } from "../shared/apps/index.ts";
import { controlFlags } from "../shared/control-center/index.ts";
import { readAbout } from "../shared/machine/index.ts";
import { Software, standIn } from "../shared/software/index.ts";
import { runPower } from "../shutdown.ts";
import { checkPath, UpdateCheck } from "../software/index.ts";
import { LevelsStore, SoundStore, shadowLevels, soundBackendFor, wpctlLevels } from "../sound/index.ts";
import { run } from "../system/index.ts";
import { setWidgetHub, WidgetHub } from "../widgets/index.ts";
import { APP_TOUCH_SOCKET, AppTouch } from "./lib/app-touch.ts";
import { appsForTv } from "./lib/apps.ts";
import { ANY_SCREEN, CURTAINS, type TvScreen } from "./lib/covering.ts";
import { tvKeep } from "./lib/keep.tsx";
import { startTvKeys } from "./lib/keys.ts";
import { tvLock } from "./lib/lock.tsx";
import { LockAfter } from "./lib/lock-after.ts";
import { MainScreen } from "./lib/main-screen.ts";
import { TV_PRINT_STYLE, TvMotion } from "./lib/motion.ts";
import { askTvText, chooseTvPin, type PromptPlace, tvSheet } from "./lib/prompts.tsx";
import { tvScaleFor } from "./lib/scale.ts";
import { computerModel } from "./lib/settings/about.ts";
import { homeTool } from "./lib/settings/home-tool.ts";
import { TvSettings } from "./lib/settings/model.ts";
import { SpeechSlot } from "./lib/settings/sound.ts";
import { preferScreenSound, tvOutputs } from "./lib/sound-out.ts";
import { Television } from "./lib/television.tsx";
import { RemoteTouch } from "./lib/touch.ts";
import { TvWindows } from "./lib/windows.ts";

const services = new Services();
const late = new Late<LateParts>();

guardProcess();
services.add("spare host", keepOverlayHostWarm());
const compositor = await connectCompositor();
if (!compositor) {
  console.error("dashi-shell: no compositor, so no TV");
  process.exit(1);
}

// The same settings.json as the desktop's, the screens big enough for a sofa, and dark throughout.
const stores = startStores(services);
const { settingsStore } = stores;
// A new resolution is asked about on the TV's own screen, answered with the remote (D1756).
const displays = await startScreens({ compositor, settingsStore, services, scaleFor: tvScaleFor, ask: (keep) => tvKeep(television.ask, screen)(keep) });
controlFlags().set({ dark: true });
// A TV's prints move unless the person said otherwise, and its own screens stand on the wallpaper (D1714, D1715).
const look = startLook(compositor, { ...displays, spaces: null, fullscreenDesktops: null }, stores, services, { style: TV_PRINT_STYLE });
compositor.curtain({ namespaces: [...CURTAINS] }).catch((error) => console.error("dashi-shell: the TV's screens show no wallpaper:", error));
const motion = new TvMotion({ pause: (paused) => look.wallpaper?.pause(paused) });

// The main screen, for what covers it; kept as screens change, its scale set just now included (D1754).
const screens = new MainScreen(compositor);
await screens.start();
services.add("main screen", () => screens.close());
const screen = (): TvScreen => screens.getSnapshot() ?? ANY_SCREEN;

const { wifi, developmentRun, bluetooth } = chooseRadios();
const { pipewire, system, wifiStore } = startSystemStores(compositor, wifi, look, services);
const promptPlace = (): PromptPlace => ({ screen: screen() });
const home = connectHome();
const signIn = signInTool();
const guards = startGuards({
  compositor,
  look,
  settingsStore,
  systemStore: system.store,
  developmentRun,
  television: {
    lock: tvLock({ home, signIn, pin: () => pinState(process.getuid?.() ?? 0) }),
    sheet: tvSheet(promptPlace),
    open: (...prompt) => television.ask(...prompt),
  },
  // The power key on the computer itself: the home has Shut Down.
  confirmShutdown: () => television.show(),
  services,
  late,
});
// The screen going off darkens the prints, and locks the TV a while later if the person chose that (D1763).
const lockAfter = new LockAfter({
  after: () => settingsStore.getSnapshot().data.idle.lockAfterSeconds,
  lock: () => void guards.lockScreen?.lock(),
  locked: guards.screenLocked,
});
services.add("lock after", () => lockAfter.stop());
if (look.idle)
  look.idle.onBlanked = (blanked) => {
    motion.darken(blanked);
    lockAfter.blanked(blanked);
  };

// Notifications, and what plays and the weather for the home and the lock.
const { notifications } = startNotices(compositor, services);
const { registryStores } = startSwitches(compositor, { settingsStore, dockPrefs: stores.dockPrefs, notifications, look, guards }, services);
const { store: notices } = notifications;
const hub = new WidgetHub({
  notify: (input) => notices.notify(input),
  system: system.store,
  notices: { subscribe: notices.subscribe, getSnapshot: () => notices.getSnapshot().history },
});
setWidgetHub(hub);
services.add("widgets", hub.start());

// The apps and their windows; what keeps the screen on (a film), and the portal's sheets.
const appCatalog = new AppCatalog();
const installedApp = (appId: string) => matchEntry(appCatalog.entries, appId);
const recent = new RankingMemory();
services.add("ranking history", () => recent.close());
const windows = new TvWindows(compositor, {
  opened: (window) => {
    appCatalog.notice(window.appId);
    television.opened(window);
  },
  left: (gone) => television.left(gone),
});
services.add("windows", () => windows.close());
startHolds({ compositor, look, arranger: windows, guards, appCatalog, pins: new PinStore({ defaults: dockDefaults(resolvePinned()) }), services });
installEntries(developmentRun);

const sound = new SoundStore(soundBackendFor({ standIn: wifi.fake, watch: pipewire }));
sound.open();
services.add("sound outputs", () => sound.close());
// A TV offers the outputs plugged in, and one chosen is heard (D1752); its sound comes out of the TV (D1733).
const outputs = tvOutputs(sound, wifi.fake ? null : run);
services.add("sound from the screen", preferScreenSound(outputs));
// The volume Settings steps, followed through PipeWire; a development run's is only remembered (sound/levels.ts).
const levels = new LevelsStore(wifi.fake ? shadowLevels(wpctlLevels(run, pipewire)) : wpctlLevels(run, pipewire));
levels.open();
services.add("volume", () => levels.close());
// Bluetooth's devices, and the pairing agent's questions, for Settings.
const bluetoothStore = new BluetoothStore(bluetooth.backend);
bluetooth.backend.setPairingHandler(bluetoothStore);
services.add("bluetooth", () => {
  bluetoothStore.close();
  bluetooth.backend.close();
});
// Dashi's voice's models, once the voice is up.
const speech = new SpeechSlot();
services.add("voice's models", () => speech.close());
// The agent's conversation in memory, ended when what was asked is forgotten; the voice sets it once it is up.
let forgetAgent = (): void => {};
const settings = new TvSettings({
  stores: { ...registryStores, settings: settingsStore },
  sound: { outputs, levels, speech },
  bluetooth: { bluetooth: bluetoothStore, power: (on) => bluetooth.backend.setPower(on) },
  home: { tool: homeTool(spawnTool), home },
  // The desktop's look for updates and its record; a TV looks only when asked (Settings › Updates), and installs nothing.
  updates: {
    check: new UpdateCheck({ software: new Software(standIn() ?? {}), notifications: notices, open: () => {}, statePath: developmentRun ? null : checkPath() }),
  },
  displays: displays.displays,
  screen: screens,
  flags: controlFlags(),
  region: stores.region.store,
  wifi: wifiStore,
  radio: radiosFor({ standIn: wifi.fake, run, wifi: wifi.radio }).wifi,
  netinfo: new NetInfoStore(wifi.fake ? fakeNetInfo() : nmcliNetInfo(run)),
  askText: (ask) => void askTvText(television.ask, promptPlace(), ask),
  signIn,
  choosePin: (onChosen) => void chooseTvPin(television.ask, promptPlace(), onChosen),
  user: sessionUser(),
  about: { about: () => readAbout(), model: () => computerModel(), restart: () => runPower("restart") },
  claude: () => import("./lib/settings/claude.ts").then(({ claudeState }) => claudeState()),
  fireworks: () => import("./lib/settings/claude.ts").then(({ fireworksState }) => fireworksState()),
  forget: async () => {
    forgetAgent();
    const { forgetAsked } = await import("./lib/agent/forget.ts");
    await forgetAsked();
  },
  account: `${sessionUser()}@${hostname()}`,
});
services.add("TV settings", () => settings.close());

// An app with screens of both kinds says what touch is for while it is in front (D1724).
const runtime = process.env.XDG_RUNTIME_DIR;
const appTouch = new AppTouch({ path: runtime ? join(runtime, APP_TOUCH_SOCKET) : null, windows: windows.getSnapshot });
services.add("apps' touch", () => appTouch.close());

const television = new Television({
  compositor,
  screens,
  windows,
  home,
  touch: new RemoteTouch(),
  appTouch,
  settings,
  media: hub.media,
  apps: () => appsForTv(appCatalog.entries, (id) => recent.frecency(id)),
  installedApp,
  launch: (entry) => {
    recent.opened(entry.id);
    launchEntry(entry);
  },
  motion,
  onLocked: guards.onLocked,
});
services.add("home", () => television.close());
services.add(
  "keys",
  startTvKeys(compositor, {
    home: () => television.show(),
    screenOff: () => void look.idle?.darken(),
    lock: () => void guards.lockScreen?.lock(),
    powerKey: () => guards.power.powerKey(),
    hardware: (name) => system.hardware.run(name),
    isLocked: guards.screenLocked,
  }),
);
await television.begin();

// Siri held is Dashi listening (D1732): loaded once the home is up, so the TV's start carries none of it.
void import("./lib/voice/start.ts")
  .then(({ startTvVoice }) => {
    const voice = startTvVoice({
      compositor,
      television,
      screen,
      apps: () => appsForTv(appCatalog.entries, (id) => recent.frecency(id)),
      installed: installedApp,
      key: (name) => system.hardware.run(name),
      media: hub.media,
      locked: guards.screenLocked,
      listens: () => settingsStore.getSnapshot().data.voice.on !== false,
      // What can't be done by rule goes to Dashi's agent, started the first time (D1753).
      agent: () => ({
        compositor,
        notifications: notices,
        settings: settingsStore,
        region: stores.region.store,
        wifi: wifiStore,
        lock: () => void guards.lockScreen?.lock(),
        locked: guards.screenLocked,
        front: () => {
          const app = television.inFront();
          const entry = app === undefined ? undefined : installedApp(app);
          return entry ? { app: entry.name, title: "" } : null;
        },
        apps: () => appsForTv(appCatalog.entries, () => 0).map((entry) => entry.name),
      }),
    });
    forgetAgent = voice.forget;
    speech.fill(voice.models);
    services.add("voice", voice.stop);
  })
  .catch((error) => console.error("dashi-shell: the TV's voice didn't start:", error));

const quit = (): void => {
  if (!services.isRunning()) return;
  services.closeAll();
  process.exit(0);
};
process.on("SIGTERM", quit);
process.on("SIGINT", quit);
