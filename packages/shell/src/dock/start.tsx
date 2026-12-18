/**
 * Starts the Dock: its settings, the pointer policy for autohiding, and its
 * surface on the primary screen (presenter.ts says when it exists). The
 * surface is a Metal host on a layer-shell surface of its own. The windows
 * are not its to report: the primary menu bar's host does (menubars.ts), so
 * the list outlives a hidden Dock.
 */

import { type Bounds, type NativeHostOptions, type NativeHostTransport, render } from "@mirinjs/metal";
import type { ReactElement } from "react";
import type { Compositor } from "../compositor/index.ts";
import type { MenuController } from "../menus/index.ts";
import type { Entry } from "../shared/app-entries/index.ts";
import type { App } from "../shared/apps/index.ts";
import { sayFirstFrame, spawnShellHost } from "../shared/metal/index.ts";
import { DOCK, DOCK_HEIGHT, TASKBAR } from "../theme.ts";
import type { ToplevelStore } from "../toplevels.ts";
import type { AttentionStore } from "./attention.ts";
import type { DockBadges } from "./badges.ts";
import type { DockController } from "./controller.ts";
import { dockKeys } from "./keys.ts";
import { Autohide } from "./lib/autohide.ts";
import { passingRightClicks } from "./lib/beneath.ts";
import { compositorEdges } from "./lib/edges.ts";
import { PICTURES_HEADROOM } from "./lib/pictures-model.ts";
import { Slide } from "./lib/slide.tsx";
import { type DockHandle, DockSurface } from "./lib/surface.ts";
import { Taskbar } from "./lib/taskbar.tsx";
import { hoverRegion } from "./lib/taskbar-hover.tsx";
import { DOCK_HEADROOM, Dock } from "./lib/view.tsx";
import type { PinStore } from "./pins.ts";
import type { DockPrefs } from "./prefs.ts";
import { DockPresenter, specOf } from "./presenter.ts";
import { dockSign } from "./sign.ts";
import type { TileStore } from "./tiles.ts";
import type { DockTrash } from "./trash.ts";
import type { PictureHost } from "./types.ts";

export interface StartDockOptions {
  prefs: DockPrefs;
  apps: readonly App[];
  catalog: readonly Entry[];
  pins: PinStore;
  toplevels: ToplevelStore;
  controller: DockController;
  menus: MenuController;
  attention: AttentionStore | null;
  /** Told where the icons are, for the compositor's minimize animation (animation-targets.ts); optional. */
  tiles?: TileStore;
  /** Null without dashi-comp: the Dock then cannot hide itself, it has no way to know where the pointer is. */
  compositor: Pick<Compositor, "inputRegion" | "edges" | "on"> | null;
  /** A Dock surface's host died by itself (on `output`): the shell decides whether the screen went with it. */
  onLost(output: string | undefined): void;
  /** Reduce Motion is on: the Dock appears and leaves without its entrance and exit. */
  reduceMotion?(): boolean;
  /** The screen under the pointer, when it reaches a bottom edge: the Dock follows the person there (presenter.ts, D555). */
  pointerScreen?(): Promise<string | undefined>;
  /** What apps say on their icons (DK-3); none without it. */
  badges?: DockBadges | null;
  /** The Trash (DK-4); none without it. */
  trash?: DockTrash | null;
  /** The taskbar's Start and search (AN-5): the launcher. */
  openLauncher?: () => void;
  /** The taskbar's hover pictures and peek (AN-5): what they ask of the compositor; none, no pictures. */
  pictures?: PictureHost | null;
}

export interface DockRuntime {
  /**
   * The Dock's home is this screen (the main display; `undefined` leaves it to the compositor): it goes
   * there when that changes, or when the screen it followed the person to is not among `screens`.
   */
  place(output: string | undefined, screens?: readonly string[]): void;
  /** The screen it is on now. */
  readonly screen: string | undefined;
  close(): void;
}

/** The Dock's layer-shell namespace, which `input-region` names it by. */
const DOCK_NAMESPACE = "dashi.dock";

type Layer = Exclude<NonNullable<NativeHostOptions["surface"]>, { role: "lock" }>;

/** The layer surface of a Dock view: the floating Dock or the full-width bar, with or without a zone for windows to stop at. */
export function viewSurface(variant: string, output: string | undefined): { height: number; margin: number; surface: Layer } {
  const { style, exclusive } = specOf(variant);
  const taskbar = style === "taskbar";
  const height = taskbar ? TASKBAR.height : DOCK_HEIGHT;
  const margin = taskbar ? 0 : DOCK.margin;
  return {
    // The Dock's surface keeps room above its panel for a magnified icon and the label (DK-2, DK-6), the taskbar's for its
    // hover pictures (AN-5); each takes clicks only on its panel, and the taskbar on its pictures while they show.
    height: height + (taskbar ? PICTURES_HEADROOM : DOCK_HEADROOM),
    margin,
    surface: {
      layer: "top",
      anchor: ["bottom", "left", "right"],
      // Windows stop above the Dock's panel; a hidden-until-needed one lies over them.
      exclusiveZone: exclusive ? height + margin : 0,
      margin: { bottom: margin },
      namespace: DOCK_NAMESPACE,
      ...(output === undefined ? {} : { output }),
    },
  };
}

/**
 * Opens `element` on a new host; `onClosed` runs once, however it ended. `beneath` is the host's for as long as it
 * is up: it passes on what the popover over it hears (`passingRightClicks`).
 */
function open(hostOptions: NativeHostOptions, element: ReactElement, onClosed: () => void, beneath?: (host: NativeHostTransport) => () => void): DockHandle {
  const host = spawnShellHost({ appId: "dev.dashi.shell", ...hostOptions });
  sayFirstFrame(host, "Dock");
  const root = render(element, host);
  const stopBeneath = beneath?.(host);
  let up = true;
  const end = (): void => {
    up = false;
    stopBeneath?.();
    root.unmount();
  };
  host.onClose(() => {
    if (!up) return;
    end();
    onClosed();
  });
  return {
    close() {
      if (!up) return;
      end();
      host.close();
    },
  };
}

/** Open a Dock view and say where it is for as long as it is up (sign.ts): the capsule sits clear of it, and a card stands on it. */
function signed(style: "dock" | "taskbar", output: string | undefined, openView: (onClosed: () => void) => DockHandle, onClosed: () => void): DockHandle {
  dockSign.place.set({ shown: true, style, panel: null, output });
  const gone = (): void => {
    const place = dockSign.place.getSnapshot();
    if (place) dockSign.place.set({ ...place, shown: false, panel: null });
  };
  const handle = openView(() => {
    gone();
    onClosed();
  });
  return {
    close() {
      gone();
      handle.close();
    },
  };
}

/**
 * What keeps an autohidden Dock out besides the pointer: a card that asks stands on it, for as long as it does; ❖ held,
 * so its slots can show their keys (D1134).
 */
function holdsOut(autohide: Pick<Autohide, "hold">): () => void {
  const stopAsking = dockSign.asking.subscribe(() => autohide.hold("ask", dockSign.asking.getSnapshot()));
  const stopKeys = dockKeys.shown.subscribe(() => autohide.hold("keys", dockKeys.shown.getSnapshot()));
  return () => {
    stopAsking();
    stopKeys();
  };
}

/**
 * The Dock's surface spans the screen's width with the panel in its middle: the compositor lets
 * clicks beside the panel through to the windows there (IPC `input-region`). Sent when it changes;
 * null is the whole surface.
 */
function regionSender(compositor: StartDockOptions["compositor"]): (rects: readonly Bounds[] | null) => void {
  let region = "";
  return (rects) => {
    const wire = rects?.map(({ x, y, width, height }) => ({ x, y, width, height })) ?? null;
    const key = JSON.stringify(wire);
    if (key === region) return;
    region = key;
    // The capsule sits beside the Dock's panel when a window fills down to it (sign.ts); the taskbar has no side.
    const panel = rects?.[0];
    const place = dockSign.place.getSnapshot();
    if (place && panel && place.style === "dock") dockSign.place.set({ ...place, panel: { x: panel.x, width: panel.width } });
    compositor
      ?.inputRegion({ namespace: DOCK_NAMESPACE, rects: wire })
      .catch((error) => console.error("dashi-shell: the Dock takes clicks across the screen:", error instanceof Error ? error.message : error));
  };
}

export function startDock(options: StartDockOptions): DockRuntime {
  const { prefs, toplevels } = options;
  const autohide = new Autohide();
  const slide = new Slide(0, () => options.reduceMotion?.() ?? false);

  const clickable = regionSender(options.compositor);

  const view = new DockSurface({
    open: (output, onClosed, variant) => {
      // A new view lays itself out and reports its tiles again.
      options.tiles?.clear();
      const { height, margin, surface } = viewSurface(variant, output);
      const shared = {
        apps: options.apps,
        catalog: options.catalog,
        pins: options.pins,
        toplevels,
        controller: options.controller,
        menus: options.menus,
        attention: options.attention,
        prefs,
        slide,
        tiles: options.tiles ?? null,
        ...(output === undefined ? {} : { output }),
      };
      const taskbar = specOf(variant).style === "taskbar";
      // The taskbar takes clicks across the screen's foot (and on its pictures while they show); the Dock only on its panel.
      if (taskbar) clickable(hoverRegion(null, null));
      const element = taskbar ? (
        <Taskbar
          {...shared}
          autohide={autohide}
          badges={options.badges ?? null}
          pictures={options.pictures ?? null}
          onRegion={(rects) => clickable(rects)}
          {...(options.openLauncher ? { openLauncher: options.openLauncher } : {})}
        />
      ) : (
        <Dock
          {...shared}
          autohide={autohide}
          badges={options.badges ?? null}
          trash={options.trash ?? null}
          // Magnification is the setting's, and off under Reduce Motion (DK-6, MO-3).
          magnify={() => prefs.snapshot.magnify && !(options.reduceMotion?.() ?? false)}
          onPanel={(bounds) => clickable([bounds])}
        />
      );
      const beneath = passingRightClicks(options.menus, output, height, margin);
      return signed(taskbar ? "taskbar" : "dock", output, (closed) => open({ title: "Dock", width: 1, height, surface }, element, closed, beneath), onClosed);
    },
    onLost: options.onLost,
  });

  const edges = options.compositor && compositorEdges(options.compositor);
  const presenter = new DockPresenter({ prefs, autohide, slide, view, edges, ...(options.pointerScreen ? { pointerScreen: options.pointerScreen } : {}) });
  presenter.start();
  // The pointer entering or leaving the band the presenter claims along the bottom edge.
  const stopEdges = options.compositor?.on((event) => event.event === "edge" && presenter.edge(event.inside));
  // An icon's menu opens on a surface of its own, so the pointer leaves the Dock: it stays out while the menu is up.
  const stopMenus = options.menus.subscribe(() => autohide.hold("menu", options.menus.getSnapshot().popover?.kind === "dock-menu"));

  const stopHolds = holdsOut(autohide);

  return {
    place: (output, screens) => presenter.place(output, screens),
    get screen() {
      return presenter.screen;
    },
    close() {
      stopHolds();
      stopMenus();
      stopEdges?.();
      presenter.close();
      autohide.close();
      slide.close();
    },
  };
}
