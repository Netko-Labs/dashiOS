/**
 * How the session looks and idles (main.tsx): the blank-and-sleep clock, the
 * compositor's window chrome, the wallpaper, the accent, the pointer, the text size, the
 * input method and X11 scaling, all applied from settings.json.
 */

import { DEFAULT_TEXT_SIZE, toolbarHeight } from "@dashi/ui";
import { AccentSync, type AppearanceDeps, CaretSync, ChromeStyle, CornerFeed, sessionDeps, WindowStyleSync } from "../appearance/index.ts";
import type { Compositor } from "../compositor/index.ts";
import type { DockPrefs } from "../dock/index.ts";
import { GlassSync } from "../glass-style.ts";
import { IdlePolicy } from "../idle.ts";
import { InputMethodRunner } from "../input-method.ts";
import { PointerSync } from "../pointer.ts";
import { idleOffReason } from "../power/index.ts";
import { type Settings, startSettings } from "../settings/index.ts";
import { DEFAULT_POINTER_SIZE } from "../shared/appearance/index.ts";
import { controlFlags } from "../shared/control-center/index.ts";
import { setOtherIconsChoice } from "../shared/icons/index.ts";
import { hostAbilities } from "../shared/metal/index.ts";
import type { System } from "../system/index.ts";
import { TextSize } from "../text-size.ts";
import { DEFAULT_WALLPAPER_MODE, type PrintStyle, reportWallpaper, startDailyWallpaper, type WallpaperChoice, WallpaperSync } from "../wallpaper/index.ts";
import { LiveWallpaperController } from "../wallpaper/live/controller.ts";
import { DEFAULT_X11_SCALING, type XwaylandChoice, type XwaylandScaling } from "../xwayland-scale.ts";
import type { Desktops } from "./desktop.ts";
import type { Services } from "./services.ts";
import type { Stores } from "./session.ts";

/** What the settings last said, for the pieces that read it later, and the ones made later. */
export interface LookState {
  /** Settings → Appearance → Reduce Motion, for what the shell itself animates (the Dock's entrance). */
  reduceMotion: boolean;
  wallpaperChoice: WallpaperChoice | null;
  /** A TV (D1715): what its prints do while the settings don't say, and its own shell says when they stand still. */
  television?: { style: PrintStyle } | undefined;
  // A live wallpaper pauses by the system store, so its controller starts after it; until
  // then a choice goes to the plain sync (wallpaper/live/).
  liveWallpaper: LiveWallpaperController | null;
  /** What X11 apps hear (xwayland-scale.ts): the settings say it, X11 scaling follows. */
  xwaylandChoice: XwaylandChoice;
  xwaylandScaling: XwaylandScaling | null;
}

export interface Look {
  state: LookState;
  idle: IdlePolicy | null;
  chromeStyle: ChromeStyle | null;
  windowStyle: WindowStyleSync | null;
  /** How glass looks and where it gives way (IPC `glass-style`, `glass-clients`; glass-style.ts). */
  glass: GlassSync | null;
  gtkCorners: CornerFeed;
  wallpaper: WallpaperSync | null;
  appearanceDeps: AppearanceDeps;
  /** Text size: what the shell's surfaces draw at (text-size.ts); the menu bars follow it (D1252). */
  textSize: TextSize;
}

/** The pieces settings.json drives. */
interface Applied extends Look {
  pointer: PointerSync | null;
  /** The caret's blink for GTK apps (appearance/caret.ts). */
  caret: CaretSync;
  inputMethod: InputMethodRunner | null;
  accent: AccentSync;
}

/** Idle, the window chrome, the wallpaper, the pointer, the text size and the input method; settings.json applied to them. */
export function startLook(
  compositor: Compositor | null,
  desktops: Desktops,
  stores: Pick<Stores, "dockPrefs" | "settingsStore">,
  services: Services,
  television?: { style: PrintStyle },
): Look {
  const look = makeLook(compositor, services);
  look.state.television = television;
  const stopSettings = compositor ? startSettings(compositor, (settings) => applySettings(look, settings, desktops, stores.dockPrefs)) : () => {};
  services.add("settings", stopSettings);
  // Change every day (WP-3): the shell moves the wallpaper on, through the settings file System Settings writes.
  const { settingsStore } = stores;
  const daily = startDailyWallpaper({
    wallpaper: () => {
      const saved = settingsStore.getSnapshot().data.wallpaper;
      return { ...saved, mode: saved.mode ?? DEFAULT_WALLPAPER_MODE };
    },
    patch: (changes) => settingsStore.patch("wallpaper", changes),
    subscribe: settingsStore.subscribe,
  });
  services.add("wallpaper each day", daily);
  return look;
}

/**
 * The shell before this one may have left screens dark (it was reloaded, or it fell), and this one doesn't
 * know: it lights them, which also ends a dark TV's swallowed presses (D1727). Lit screens are left alone.
 */
async function lightAtStart(compositor: Compositor | null): Promise<void> {
  try {
    const dark = (await compositor?.outputs())?.some((output) => output.enabled && !output.lit) ?? false;
    if (dark) await compositor?.power({ on: true });
  } catch (error) {
    console.error(`dashi-shell: power: ${String(error)}`);
  }
}

/** Only personal photos can dim with Dark Mode. The lock may show the default instead. */
function followWallpaper(compositor: Compositor | null, wallpaper: WallpaperSync | null, services: Services): void {
  if (!compositor || !wallpaper) return;
  const flags = controlFlags();
  wallpaper.setDark(flags.getSnapshot().dark);
  services.add(
    "photo dimming",
    flags.subscribe(() => wallpaper.setDark(flags.getSnapshot().dark)),
  );
  const stopEvents = compositor.on((event) => {
    if (event.event === "wallpaper") {
      if (!event.ok && wallpaper.fallback(event.path)) return;
      reportWallpaper(event);
    } else if (event.event === "lock") wallpaper.setLocked(event.locked);
  });
  services.add("wallpaper events", stopEvents);
  void compositor
    .session()
    .then((session) => wallpaper.setLocked(session.locked))
    .catch(() => {});
}

function makeLook(compositor: Compositor | null, services: Services): Applied {
  // ~/.config/dashi/settings.json: input devices and the layout go to dashi-comp;
  // idle is ours (blank the screens when the user is away), except inside
  // another desktop, whose idle clock keeps the real screen (power/nested.ts).
  const idleOff = idleOffReason();
  if (compositor && idleOff) console.error(`dashi-shell: idle: off (${idleOff}; DASHI_IDLE=1 turns it on)`);
  const idle = compositor && !idleOff ? new IdlePolicy(compositor) : null;
  if (idle) void lightAtStart(compositor);
  services.add("idle", () => idle?.stop());
  // How the compositor draws window chrome: Dark Mode's title bars and the
  // Appearance setting's corners, both over IPC `chrome` (appearance/chrome.ts).
  const chromeStyle = compositor ? new ChromeStyle(compositor) : null;
  // The depth between windows: shadows, the hairline, the optional ring (IPC `window-style`; appearance/window-style.ts).
  const windowStyle = compositor ? new WindowStyleSync(compositor) : null;
  const glass = compositor ? new GlassSync(compositor) : null;
  // GTK apps round their own windows to the same radius (shared/appearance/gtk-colors.ts).
  const gtkCorners = new CornerFeed();
  // The wallpaper behind the windows and the lock screen (IPC `wallpaper`; wallpaper/).
  const wallpaper = compositor ? new WallpaperSync(compositor) : null;
  followWallpaper(compositor, wallpaper, services);
  const state: LookState = {
    reduceMotion: false,
    wallpaperChoice: null,
    liveWallpaper: null,
    xwaylandChoice: { scaling: DEFAULT_X11_SCALING, pointerSize: DEFAULT_POINTER_SIZE },
    xwaylandScaling: null,
  };
  services.add("live wallpaper", () => state.liveWallpaper?.stop());
  // What other apps read about Dark Mode, the font, and the pointer (appearance/, pointer.ts).
  const appearanceDeps = sessionDeps();
  // The pointer's size: the compositor's, GTK's, and X11's (pointer.ts).
  const pointer = compositor ? new PointerSync({ compositor, gate: appearanceDeps.gate, has: appearanceDeps.has, run: appearanceDeps.run }) : null;
  // Text size: the shell's surfaces (through @dashi/ui) and GTK's (text-size.ts).
  const textSize = new TextSize(compositor ? { gate: appearanceDeps.gate, has: appearanceDeps.has, run: appearanceDeps.run } : null).connect();
  // The input method the person picked, run as the shell's own child (input-method.ts); only in a real
  // session, where the shell may change what apps read: a nested run would replace the host's.
  const inputMethod =
    compositor && appearanceDeps.gate.on
      ? new InputMethodRunner({
          has: appearanceDeps.has,
          env: process.env,
          spawn: (command) => {
            const child = Bun.spawn([...command], { stdin: "ignore", stdout: "ignore", stderr: "inherit" });
            return { exited: child.exited, kill: () => child.kill() };
          },
        })
      : null;
  services.add("input method", () => inputMethod?.stop());
  // The accent (one of Ristretto's ten, CO-10), for every process to paint from (appearance/accent.ts).
  const accent = new AccentSync({ flags: controlFlags() });
  const caret = new CaretSync({ gate: appearanceDeps.gate, has: appearanceDeps.has, run: appearanceDeps.run });
  return { state, idle, chromeStyle, windowStyle, glass, gtkCorners, wallpaper, appearanceDeps, pointer, caret, textSize, inputMethod, accent };
}

/** settings.json, read or changed: every piece it drives follows. */
function applySettings(look: Applied, settings: Settings, desktops: Desktops, dockPrefs: DockPrefs): void {
  const { state, idle, chromeStyle, windowStyle, gtkCorners, wallpaper } = look;
  const { fullscreenDesktops, spaces } = desktops;
  state.reduceMotion = settings.appearance.reduceMotion;
  void look.pointer?.apply(settings.appearance.pointerSize);
  void look.textSize.apply(settings.appearance.textSize);
  look.accent.apply(settings.appearance.accent);
  look.inputMethod?.apply(settings.inputMethod.engine);
  const choice = { scaling: settings.appearance.x11Apps, pointerSize: settings.appearance.pointerSize };
  if (choice.scaling !== state.xwaylandChoice.scaling || choice.pointerSize !== state.xwaylandChoice.pointerSize) {
    state.xwaylandChoice = choice;
    state.xwaylandScaling?.refresh();
  }
  if (idle) idle.wakeOnly = state.television;
  void idle?.blankAfter(settings.idle.blankAfterSeconds);
  void idle?.sleepAfter(settings.idle.sleepAfterSeconds);
  // On a TV a window fills the screen, with no bar over it to round its top corners into: the wallpaper showed there.
  chromeStyle?.setCorners(state.television ? "none" : settings.appearance.cornerRadius);
  // Nor is a window there the person's to size: a press at the screen's edge is the app's (D1726).
  chromeStyle?.setResize(!state.television);
  gtkCorners.set(settings.appearance.cornerRadius);
  chromeStyle?.setReduceMotion(settings.appearance.reduceMotion);
  // Text size grows Dashi's windows' toolbars; the compositor keeps their lights on its middle (D1165).
  chromeStyle?.setRow(toolbarHeight(settings.appearance.textSize));
  hostAbilities.setReduceMotion(settings.appearance.reduceMotion);
  hostAbilities.setCaretBlink(settings.appearance.blinkCaret);
  void look.caret.apply(settings.appearance.blinkCaret);
  sayHostLook();
  windowStyle?.set({ highlight: settings.appearance.highlightActiveWindow, reduceMotion: settings.appearance.reduceMotion });
  const { reduceTransparency, lighterGlassOnSaver, tintGlass, increaseContrast, wordsAndShapes, textSize } = settings.appearance;
  look.glass?.set({ reduceTransparency, lighterOnSaver: lighterGlassOnSaver, tintGlass, increaseContrast });
  // Every process paints its cards, tiles and switches, and sizes its words, from the flags (shared/control-center/flags.ts,
  // D1162, D1164, D1165).
  controlFlags().set({
    contrast: increaseContrast ? true : undefined,
    shapes: wordsAndShapes ? true : undefined,
    textSize: textSize !== DEFAULT_TEXT_SIZE ? textSize : undefined,
  });
  look.glass?.setApps(settings.appearance.glassForApps);
  setOtherIconsChoice(settings.appearance.otherIcons, settings.appearance.otherIconsApps);
  const saved = settings.appearance.wallpaper;
  const print = saved.style === undefined && state.television ? { ...saved, style: state.television.style } : saved;
  state.wallpaperChoice = state.reduceMotion && print.style === "live" ? { ...print, style: "static" } : print;
  if (state.liveWallpaper) state.liveWallpaper.apply(state.wallpaperChoice);
  else wallpaper?.apply(state.wallpaperChoice);
  dockPrefs.apply(settings.dock);
  if (fullscreenDesktops) fullscreenDesktops.enabled = settings.spaces.fullscreenDesktop;
  void spaces?.controller.apply(settings.spaces);
}

/** Battery saver on or off: glass sees the wallpaper only (glass-style.ts, D723), and every breath holds still (D1343). */
export function followBatterySaver(look: Look, saver: boolean): void {
  look.glass?.set({ batterySaver: saver });
  hostAbilities.setBatterySaver(saver);
  sayHostLook();
}

/**
 * What the shell's hosts hear of Reduce Motion and the caret's blink, for every app's process to tell its own host
 * (shared/metal/look.ts, D1534): through Control Center's file, as Dark Mode goes.
 */
function sayHostLook(): void {
  controlFlags().set({
    reduceMotion: hostAbilities.reducesMotion() ? true : undefined,
    steadyCaret: hostAbilities.blinksCaret() ? undefined : true,
  });
}

/** A live wallpaper's pausing, once the system store it pauses by is up. */
export function startLiveWallpaper(look: Look, compositor: Compositor | null, system: System): void {
  const { wallpaper, idle, state } = look;
  // On a TV a window covers the screen whenever an app runs, and the home shows the wallpaper over it: its shell pauses.
  if (!compositor || !wallpaper || state.television) return;
  const controller = new LiveWallpaperController({
    compositor,
    sync: wallpaper,
    battery: () => system.store.getSnapshot().battery,
  });
  state.liveWallpaper = controller;
  if (idle) idle.onBlanked = (blanked) => controller.screensBlanked(blanked);
  system.store.subscribe(() => controller.powerChanged());
  if (state.wallpaperChoice) controller.apply(state.wallpaperChoice);
  void controller.start().catch((error) => console.error("dashi-shell: the live wallpaper's pausing did not start:", error));
}
