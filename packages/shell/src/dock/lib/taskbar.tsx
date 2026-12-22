/**
 * The taskbar: the Dock's other style, a bar across the bottom of the screen in Windows' ergonomics (design.html AN-5,
 * the Mochi set's `desk/src/bar.js`). Icons only, never titles: Start (the mark) and search at its left, which open the
 * launcher, then one key per app (taskbar-model.ts), the bar's glass its tile: each glyph alone on it (IC-5), lit while
 * its app runs, its marks under it (a dash per window, three at most; long for the window in front; pink for one that
 * asks), no light behind it (D1390); a press is the kit's one press. A click is Windows' rule; a right-click (or a held
 * press) opens the menu an icon has in the Dock; a kept app's key moves when dragged along the bar, and dragging it up
 * out of the bar unpins it (press.ts). The menu bar above keeps the clock and the status icons, always (AN-5).
 */

import { Frosted, LOGO, pressInset, SEARCH, useColors, usePressWeight } from "@dashios/ui";
import { type Bounds, type PointerInfo, Svg, View } from "@mirinjs/metal";
import { useEffect, useRef, useState } from "react";
import { appFor } from "../../apps.ts";
import type { MenuController } from "../../menus/index.ts";
import type { Entry } from "../../shared/app-entries/index.ts";
import type { App } from "../../shared/apps/index.ts";
import { TASKBAR } from "../../theme.ts";
import { type ToplevelStore, useToplevels } from "../../toplevels.ts";
import { type AttentionStore, useAttention } from "../attention.ts";
import { type DockBadges, entryBadge, useBadges } from "../badges.ts";
import { type DockController, useStarting } from "../controller.ts";
import { dockLayout, matchEntry } from "../layout.ts";
import { type PinStore, usePins } from "../pins.ts";
import type { DockPrefs } from "../prefs.ts";
import type { TileStore } from "../tiles.ts";
import type { PictureHost } from "../types.ts";
import type { Autohide } from "./autohide.ts";
import { reorderByCenters, reorderIndex } from "./gesture.ts";
import { buildDockMenu, buildDockOptionsMenu } from "./menu.ts";
import { inPreviewOrder, type PressSetup, usePress } from "./press.ts";
import { iconRise, Painted, panelOpacity, Slide, type SlideState, useSlide } from "./slide.tsx";
import { type TaskbarHover, useTaskbarHover } from "./taskbar-hover.tsx";
import { TaskbarKeyView } from "./taskbar-key.tsx";
import { type TaskbarKey, taskbarCenters, taskbarKeys } from "./taskbar-model.ts";

/** The distance a drag must cover to pass a neighbor when the keys have not been measured. */
const UNMEASURED_SLOT = TASKBAR.pitch;

/** Only a press going down brings its setup; the phases after it use the one it made. */
const NO_SETUP: PressSetup = { order: [], targetOf: (from) => from, onHold: () => {} };

/** The slide of a bar that stays put. */
const STILL = new Slide();

interface TaskbarProps {
  /** The apps the menu bar names windows by (the Dock's first-run defaults). */
  apps: readonly App[];
  catalog: readonly Entry[];
  pins: PinStore;
  toplevels: ToplevelStore;
  controller: DockController;
  menus: MenuController;
  /** The screen the bar is on (an output name); its menus open there. */
  output?: string;
  attention?: AttentionStore | null;
  prefs?: Pick<DockPrefs, "snapshot"> | null;
  /** Told while a key is pressed (the bar then stays out). */
  autohide?: Autohide | null;
  slide?: Slide | null;
  /** Told where each app's key is, for the minimize animation (animation-targets.ts). */
  tiles?: Pick<TileStore, "set"> | null;
  /** Start and search: the launcher. */
  openLauncher?: () => void;
  /** What apps say on their keys (DK-3): a count, a progress. */
  badges?: DockBadges | null;
  /** The hover pictures' and peek's compositor (AN-5); none: no pictures. */
  pictures?: PictureHost | null;
  /** Told the rects of the surface that take the pointer: the bar, and the pictures while they show. */
  onRegion?: (rects: readonly Bounds[]) => void;
}

/** What a press needs: the kept apps' order, where a drag drops, and the menu a hold opens. */
function pressSetup(order: readonly string[], laid: ReadonlyMap<string, Bounds>, onHold: () => void): PressSetup {
  const centers = taskbarCenters(order, laid);
  return {
    order,
    targetOf: (from, dx) => (centers ? reorderByCenters(centers, from, dx) : reorderIndex(from, dx, UNMEASURED_SLOT, order.length)),
    onHold,
  };
}

/** The bar: thin glass the screen's width (its solid twin where glass is off), its keys in a row from the left, at the surface's foot. */
function barStyle(slid: SlideState) {
  return {
    height: TASKBAR.height,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: TASKBAR.inset,
    paddingRight: TASKBAR.inset,
    position: "relative",
    top: Math.round(slid.position * TASKBAR.height),
    opacity: panelOpacity(slid),
  } as const;
}

/** Start or search: a glyph on the bar, nothing under the pointer (D1390); held, the kit's one press, as an app's key. */
function SystemKey({ markup, label, onPress, testID }: { markup: string; label: string; onPress?: (() => void) | undefined; testID: string }) {
  const colors = useColors();
  const [held, setHeld] = useState(false);
  const glyph = TASKBAR.glyph - 2 * pressInset(usePressWeight(held), TASKBAR.glyph);
  return (
    <View
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => onPress?.()}
      onPointer={(event) => {
        if (event.phase === "down") setHeld(true);
        if (event.phase === "up") setHeld(false);
      }}
      // Past the key Metal reports no release: a press that leaves it is over.
      onHoverChange={(inside) => !inside && setHeld(false)}
      style={{ width: TASKBAR.pitch, height: TASKBAR.height, alignItems: "center", justifyContent: "center" }}
    >
      <Svg markup={markup} size={glyph} color={colors.text} />
    </View>
  );
}

/** The keys' row: one key per app, each told whether its app asks, its badge, its press, its drag and its pictures. */
function KeyRow(props: { bar: ReturnType<typeof useBar>; hover: TaskbarHover; tiles: Pick<TileStore, "set"> | null; controller: DockController }) {
  const { bar, hover, tiles, controller } = props;
  return (
    <>
      {bar.keys.map((key, index) => (
        <TaskbarKeyView
          key={key.key}
          taskbarKey={key}
          rise={iconRise(bar.slid.rise, index)}
          starting={bar.starting.has(key.entry.key)}
          attention={bar.wanting.has(key.entry.key)}
          badge={entryBadge(bar.said, key.entry)}
          dim={bar.preview?.dragging === key.entry.key ? (bar.preview.pulledOut ? 0.3 : 0.6) : 1}
          onHover={(inside) => hover.keyHover(key.key, inside)}
          onPress={() => {
            hover.dismiss();
            if (!bar.swallows(key.entry.key)) controller.pressKey(key.entry);
          }}
          onBringForward={() => controller.press(key.entry)}
          onPointer={(event) => {
            if (event.phase === "down") hover.dismiss();
            bar.pointer(key, event);
          }}
          onLayout={(bounds) => {
            bar.laid.current.set(key.key, bounds);
            tiles?.set(key.entry.key, bounds);
          }}
          onMenu={(x) => {
            hover.dismiss();
            bar.openMenu(key.key, x);
          }}
        />
      ))}
    </>
  );
}

/** The bar's state: its keys, what they say, where they were laid, and what a press or a right-click on one does. */
function useBar(props: TaskbarProps) {
  const { apps, catalog, pins, toplevels, controller, menus, output, attention = null, autohide = null, slide = null } = props;
  const windows = useToplevels(toplevels);
  const starting = useStarting(controller);
  const wanting = useAttention(attention);
  const said = useBadges(props.badges ?? null);
  const layout = dockLayout(usePins(pins), catalog, windows);
  const slid = useSlide(slide ?? STILL);
  const { preview, pointer: press, swallows } = usePress(pins, autohide);
  // While an app is dragged the others make room for it.
  const keys = taskbarKeys({ ...layout, pinned: [...inPreviewOrder(layout.pinned, preview)] });
  /** Where each key was last laid out (window pixels); a drag measures the kept apps' keys from this. */
  const laid = useRef(new Map<string, Bounds>());

  const focused = windows.find((window) => window.activated);
  const appName = focused ? appFor(apps, focused, (appId) => matchEntry(catalog, appId)).name : "Desktop";
  const latest = useRef({ keys, appName, layout });
  latest.current = { keys, appName, layout };

  const above = TASKBAR.height + TASKBAR.menuGap;
  // A right-click on a key opens the key's menu only: Metal gives it to the innermost view.
  const openMenu = (key: string, x: number) => {
    const found = latest.current.keys.find((each) => each.key === key);
    if (found) void menus.openDockMenu(x, buildDockMenu(found.entry), latest.current.appName, output, above);
  };
  const pointer = (key: TaskbarKey, event: PointerInfo) => {
    const order = latest.current.layout.pinned.map((entry) => entry.key);
    const place = order.indexOf(key.entry.key);
    const setup = event.phase === "down" ? pressSetup(order, laid.current, () => openMenu(key.key, event.x)) : NO_SETUP;
    press(key.entry, place < 0 ? null : place, event, setup);
  };
  return { keys, laid, slid, starting, wanting, said, preview, swallows, appName, above, openMenu, pointer };
}

export function Taskbar(props: TaskbarProps) {
  const { menus, output, prefs = null, slide = null, tiles = null } = props;
  const bar = useBar(props);
  const [width, setWidth] = useState<number | null>(null);
  const hover = useTaskbarHover({ host: props.pictures ?? null, keys: bar.keys, laid: bar.laid, width, output, onRegion: props.onRegion });
  // The pictures go while the bar moves (autohide) or an app is dragged.
  const moving = bar.slid.position > 0 || bar.preview?.dragging !== undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: dismissed as the bar starts moving.
  useEffect(() => {
    if (moving) hover.dismiss();
  }, [moving]);
  return (
    <View style={{ flex: 1, flexDirection: "column", justifyContent: "flex-end" }}>
      {hover.panel}
      <Frosted
        level="thin"
        testID="taskbar"
        onLayout={(bounds) => setWidth(bounds.width)}
        onContextMenu={(event) => {
          if (prefs) void menus.openDockMenu(event.x, buildDockOptionsMenu(prefs.snapshot), bar.appName, output, bar.above);
        }}
        style={barStyle(bar.slid)}
      >
        <Painted slide={slide} />
        <SystemKey markup={LOGO} label="Start" onPress={props.openLauncher} testID="taskbar-start" />
        <SystemKey markup={SEARCH} label="Search" onPress={props.openLauncher} testID="taskbar-search" />
        <KeyRow bar={bar} hover={hover} tiles={tiles} controller={props.controller} />
      </Frosted>
    </View>
  );
}
