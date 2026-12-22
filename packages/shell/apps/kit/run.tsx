/**
 * Starting a first-party app: one process per app (`bun apps/<name>/main.tsx
 * [host]`), one Metal host per window. `runApp` finds the host the way the
 * shell does, opens the window with the app's id (the Dock and the menu bar
 * name and draw it from that id, src/shared/apps/first-party.ts), follows Dark Mode, and
 * exits the process when the window goes: with `closeCode` when the person
 * closes it, with the code given to `quit` when the app does. A close from
 * outside (the close control, ❖W, ❖Q, the Dock's Quit, logging out) is a
 * request the app answers (close.ts): at once when it has nothing to lose,
 * else after it asked.
 */

import { existsSync } from "node:fs";
import { hostTextAntialiasing, KeyLayer, MenuIcons, TextSelectionLook } from "@dashios/ui";
import { type NativeHostTransport, type NativeRoot, render, spawnNativeHost, type TitleBarStyle } from "@mirinjs/metal";
import type { ReactElement, ReactNode } from "react";
import { AppIcon, METAL_HOST } from "../../src/shared/apps/index.ts";
import { connectDarkMode, connectTextSize } from "../../src/shared/control-center/index.ts";
import { appNameEnv, hostAbilities, noteHost, onWindowTyping, Surface, windowSurface } from "../../src/shared/metal/index.ts";
import { followDarkMode } from "./appearance.ts";
import { closeRequests } from "./close.ts";
import { followHostLook } from "./host-look.ts";
import { serveControl } from "./lib/control.ts";
import { menusClient } from "./menus.ts";
import { setProcessName } from "./name.ts";

export interface Size {
  width: number;
  height: number;
}

export interface AppOptions {
  /** `dev.dashi.<name>`: the window's app id, as listed in src/shared/apps/first-party.ts. */
  id: string;
  title: string;
  size: Size;
  /**
   * The smallest the person can make the window (LA-3): where its one row and
   * its buttons still fit. Every window states one. The compositor stops a
   * resize there; the zoom control still zooms, so the layout should grow
   * with the window.
   */
  minSize: Size;
  /**
   * `unified` (the default) runs the content to the top edge with the
   * compositor's window controls over it, where the compositor can (Dashi's);
   * elsewhere, and with `standard`, the window has an ordinary title bar.
   * `MIRIN_METAL_TITLEBAR=standard` forces the ordinary one.
   */
  titleBar?: TitleBarStyle;
  /** The Metal host, for an app whose command line is not only a host path (Preview takes files). */
  host?: string;
  /** The exit status when the window is closed or the process is told to stop; 0 by default (a dialog's close is a Cancel, 1). */
  closeCode?: number;
  /**
   * While a text field has the keyboard, its text chords (❖A, ❖C, ❖X, ❖V,
   * ❖Z, ⇧❖Z) go to it before the app's rows that show them (src/shared/metal/typing.ts); on
   * by default. Text Editor turns it off: its rows already act on the field
   * with the keyboard, and its Undo is the document's.
   */
  textChordsToFields?: boolean;
}

export interface RunningApp {
  host: NativeHostTransport;
  root: NativeRoot;
  /** Closes the window; the process exits, with `code` (0 by default). */
  quit(code?: number): void;
}

/**
 * The Metal host: `--host <path>` on the command line, else a path given there
 * (an app that takes no files), else the shell's (`DASHI_METAL_HOST`, else the
 * sibling mirin build). An app that takes files uses `--host`, since a file is a path too.
 */
export function hostBinary(argv: readonly string[] = Bun.argv.slice(2)): string {
  const flag = argv.indexOf("--host");
  const named = flag >= 0 ? argv[flag + 1] : undefined;
  if (named) return named;
  return argv.find((arg) => arg.includes("/")) ?? METAL_HOST;
}

/** `MIRIN_METAL_SIZE=WxH` overrides the app's size (checks open windows at a size of their choosing). */
function sizeFrom(env: string | undefined, fallback: Size): Size {
  const match = env?.match(/^(\d+)x(\d+)$/);
  return match ? { width: Number(match[1]), height: Number(match[2]) } : fallback;
}

/** The app's Metal host: its window at the size asked (or the environment's), its least size, its title bar. */
function spawnAppHost(binary: string, options: AppOptions): ReturnType<typeof spawnNativeHost> {
  const size = sizeFrom(process.env.MIRIN_METAL_SIZE, options.size);
  const titleBar: TitleBarStyle = process.env.MIRIN_METAL_TITLEBAR === "standard" ? "standard" : (options.titleBar ?? "unified");
  // The app's name for screen readers, whatever the window is titled later.
  const env = appNameEnv(options.title);
  const least = { minWidth: options.minSize.width, minHeight: options.minSize.height };
  // Reduce Motion and the caret's blink as the shell said them (shared/metal/look.ts, D1534); changes follow.
  const motion = hostAbilities.reducesMotion() ? { reduceMotion: true } : {};
  const caret = hostAbilities.blinksCaret() ? {} : { caretBlink: false };
  return noteHost(
    spawnNativeHost(binary, {
      title: options.title,
      appId: options.id,
      width: size.width,
      height: size.height,
      ...least,
      titleBar,
      // Grays, or what the environment opted in to (D142).
      textAntialiasing: hostTextAntialiasing(),
      env,
      askToClose: true,
      ...motion,
      ...caret,
    }),
  );
}

/** A menu row's app icon (Open With's): as the Dock and the launcher draw it, squircle and all (D1790). */
const menuIcon = (path: string, size: number): ReactNode => <AppIcon source={path} style={{ width: size, height: size }} />;

export function runApp(options: AppOptions, element: ReactElement): RunningApp {
  const binary = options.host ?? hostBinary();
  if (!existsSync(binary)) {
    console.error(`${options.id}: no Metal host at ${binary}; build mirin's crates/mirin-metal (cargo build --release) or set DASHI_METAL_HOST`);
    process.exit(1);
  }
  setProcessName(options.title);
  connectDarkMode();
  // Text size reaches Dashi's own windows (TY-3, D1165): the size the shell resolved, followed as Dark Mode is.
  connectTextSize();
  const stopFollowing = followDarkMode();
  const stopHostLook = followHostLook();
  const host = spawnAppHost(binary, options);
  // What a view may know of its window: whether its host says where a scroll view stands (src/shared/metal/surface.ts).
  const surface = windowSurface(host);
  const root = render(
    <TextSelectionLook>
      {/* While ❖ is held over the window, its controls wear their keys (the shell says so over the menus channel; UI-20). */}
      <KeyLayer source={menusClient().keyLayer}>
        <Surface.Provider value={surface}>
          <MenuIcons.Provider value={menuIcon}>{element}</MenuIcons.Provider>
        </Surface.Provider>
      </KeyLayer>
    </TextSelectionLook>,
    host,
  );
  const stopControl = serveControl(host, root);
  let open = true;
  const closeCode = options.closeCode ?? 0;
  const finish = (code: number): void => {
    if (!open) return;
    open = false;
    root.unmount();
    stopFollowing();
    stopHostLook();
    stopControl();
    process.exit(code);
  };
  host.onClose(() => finish(closeCode));
  // A field with the keyboard answers the text chords itself (src/shared/metal/typing.ts).
  if (options.textChordsToFields !== false) onWindowTyping(host, (typing) => menusClient().setTyping(typing));
  // ❖Q, Quit, logging out: the shell says so first, and the close request after is a quit.
  menusClient().onQuit(() => closeRequests.quitting());
  // That quit called off (a log out cancelled): the question it put up goes (close.ts).
  menusClient().onStay(() => closeRequests.withdraw());
  // Asked to close from outside: the app's answer (close.ts), else at once.
  host.onEvent((event) => {
    if (event.type !== "close-request") return;
    closeRequests.request(() => {
      host.close();
      finish(closeCode);
    });
  });
  // Told to stop (kill, logout): the window goes with the process. The Metal
  // host is a process of its own and would otherwise stay on screen.
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) {
    process.on(signal, () => {
      host.close();
      finish(closeCode);
    });
  }
  return {
    host,
    root,
    quit(code = 0) {
      host.close();
      finish(code);
    },
  };
}
