/**
 * The Dock's panel (DK-1): thin glass, radius `GLASS.dock.radius`, the rim
 * and hairline the compositor draws round it; the kept apps, then the ones
 * running that aren't, then minimized windows, then the Trash (DK-4), a
 * 1 pt divider between each group. Andon's lamps (AN-1) lie in a row of
 * their own under the icons, laid out as the icons are, so no lamp lies over
 * a neighbour's tile. A card that asks rings it pink and dims the icons
 * (sign.ts). Each icon reports the pointer coming onto it, for the label and
 * magnification (view.tsx keeps which one).
 */

import { Frosted, GLASS, SPACE, useColors, useDark } from "@dashi/ui";
import { type Bounds, type PointerInfo, View } from "@mirinjs/metal";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { iconPath } from "../../shared/apps/index.ts";
import { DOCK } from "../../theme.ts";
import { type Badge, entryBadge } from "../badges.ts";
import { slotKey } from "../keys.ts";
import type { DockEntry, MinimizedEntry } from "../layout.ts";
import { ASK_RIM, dockSign } from "../sign.ts";
import type { TileStore } from "../tiles.ts";
import { AT_REST, type KeyState } from "./andon.ts";
import { appColour, isLit, keyState } from "./app-colour.ts";
import { Divider, DockIcon } from "./icon.tsx";
import { KeyLamps } from "./lamp.tsx";
import { magnified, magnifiedSize } from "./magnify.ts";
import { iconRise, panelOpacity, type SlideState } from "./slide.tsx";

/** The Trash's key among the Dock's icons. */
export const TRASH_KEY = "dock:trash";

/** The icon under the pointer: its key, its place in the row (dividers left out), its name and its bounds. */
export interface Hovered {
  key: string;
  index: number;
  name: string;
  bounds: Bounds | null;
}

export interface DockPanelProps {
  /** The kept apps, in the order they show now (a dragged one moved). */
  pinned: readonly DockEntry[];
  running: readonly DockEntry[];
  minimized: readonly MinimizedEntry[];
  slid: SlideState;
  starting: ReadonlySet<string>;
  wanting: ReadonlySet<string>;
  badges: ReadonlyMap<string, Badge>;
  /** The Trash: whether it is full; null leaves it out (the taskbar has none). */
  trash: { full: boolean } | null;
  /** The icon magnification grows round (magnify.ts); null: none. */
  magnifyAt: number | null;
  /** The key of the icon under the pointer (its lamp lights white, AN-2), or null. */
  hoverKey?: string | null;
  opacityOf(key: string): number;
  tiles: Pick<TileStore, "set"> | null;
  onPanel?: (bounds: Bounds) => void;
  onHover(hovered: Hovered | null, key: string): void;
  onPress(entry: DockEntry): void;
  onPointer(entry: DockEntry, place: number | null, centerX: number, event: PointerInfo): void;
  onMenu(key: string, centerX: number): void;
  onOptions(x: number): void;
  onRestore(id: number): void;
  onTrash(): void;
  onTrashMenu(centerX: number): void;
  onTrashDrop(paths: readonly string[]): void;
  /** ❖ is held: the first nine apps wear their keys (D1134). */
  keysShown?: boolean;
}

/** One key in the Dock, for its icon and its lamps alike: a kept or running app, a minimized window, the Trash. */
interface Key {
  key: string;
  index: number;
  icon: string;
  appId: string;
  running: boolean;
  state: KeyState;
  entry: DockEntry | null;
  minimized: MinimizedEntry | null;
}

/** Every key in the row's order, by group: the kept, the running, the minimized windows, the Trash. */
function keysOf(props: DockPanelProps, dragOver: boolean): Key[][] {
  const { pinned, running, minimized } = props;
  const app = (entry: DockEntry, index: number, kept: boolean): Key => {
    const state = keyState(entry, { hover: props.hoverKey === entry.key, attention: props.wanting.has(entry.key) });
    const runs = !kept || entry.windows.length > 0 || props.starting.has(entry.key);
    return { key: entry.key, index, icon: entry.app.icon, appId: entry.app.id, running: runs, state, entry, minimized: null };
  };
  const groups = [
    pinned.map((entry, index) => app(entry, index, true)),
    running.map((entry, index) => app(entry, pinned.length + index, false)),
    minimized.map((each, at): Key => {
      const key = `minimized:${each.window.id}`;
      const state = { ...AT_REST, hover: props.hoverKey === key };
      return { key, index: pinned.length + running.length + at, icon: each.app.icon, appId: each.app.id, running: false, state, entry: null, minimized: each };
    }),
  ];
  if (!props.trash) return groups;
  const index = pinned.length + running.length + minimized.length;
  const state = { ...AT_REST, hover: props.hoverKey === TRASH_KEY, drag: dragOver };
  const icon = iconPath(props.trash.full ? "trash-full" : "trash");
  return [...groups, [{ key: TRASH_KEY, index, icon, appId: "", running: false, state, entry: null, minimized: null }]];
}

export function DockPanel(props: DockPanelProps) {
  // A card asks (sign.ts): the icons dim under a pink rim, a sign no window can draw.
  const asking = useSyncExternalStore(dockSign.asking.subscribe, dockSign.asking.getSnapshot);
  const dim = asking ? ASK_RIM.dim : 1;
  const [dragOver, setDragOver] = useState(false);
  const { slid, tiles } = props;
  const groups = keysOf(props, dragOver);
  const hover = (key: string, index: number, name: string) => (hovered: boolean, bounds?: Bounds) =>
    props.onHover(hovered ? { key, index, name, bounds: bounds ?? null } : null, key);
  const look = (index: number) => ({ magnified: magnified(index, props.magnifyAt), rise: iconRise(slid.rise, index) });
  const appIcon = (key: Key, entry: DockEntry) => {
    const kept = key.index < props.pinned.length;
    return (
      <DockIcon
        key={key.key}
        label={entry.app.name}
        icon={entry.app.icon}
        running={key.running}
        state={key.state}
        lit={isLit(key.running, key.state)}
        badge={entryBadge(props.badges, entry)}
        opacity={(kept ? props.opacityOf(entry.key) : 1) * dim}
        onPress={() => props.onPress(entry)}
        onPointer={(event, centerX) => props.onPointer(entry, kept ? key.index : null, centerX, event)}
        onMenu={(centerX) => props.onMenu(entry.key, centerX)}
        onTile={(bounds) => tiles?.set(entry.key, bounds)}
        onHover={hover(entry.key, key.index, entry.app.name)}
        {...look(key.index)}
        {...(props.keysShown && slotKey(key.index) ? { keys: slotKey(key.index) ?? "" } : {})}
        testID={`dock-${entry.app.name}`}
      />
    );
  };
  const windowIcon = (key: Key, { window, app }: MinimizedEntry) => {
    const label = window.title ? `${app.name}: ${window.title}` : app.name;
    return (
      <DockIcon
        key={key.key}
        label={label}
        icon={app.icon}
        running={false}
        state={key.state}
        opacity={0.82 * dim}
        onPress={() => props.onRestore(window.id)}
        onHover={hover(key.key, key.index, label)}
        {...look(key.index)}
        testID={`dock-minimized-${window.id}`}
      />
    );
  };
  const trashIcon = (key: Key) => (
    <DockIcon
      key={key.key}
      label="Trash"
      icon={key.icon}
      running={false}
      state={key.state}
      lit={props.trash?.full === true}
      opacity={dim}
      onPress={props.onTrash}
      onMenu={props.onTrashMenu}
      onDrop={props.onTrashDrop}
      onDragOver={setDragOver}
      onHover={hover(TRASH_KEY, key.index, "Trash")}
      {...look(key.index)}
      testID="dock-trash"
    />
  );
  const iconOf = (key: Key) => (key.entry ? appIcon(key, key.entry) : key.minimized ? windowIcon(key, key.minimized) : trashIcon(key));
  const rows = groups.filter((group) => group.length > 0);
  return (
    <PanelGlass asking={asking} slid={slid} onPanel={props.onPanel} onOptions={props.onOptions}>
      <DockLamps groups={rows} magnifyAt={props.magnifyAt} />
      {rows.flatMap((group, at) => [...(at > 0 ? [<Divider key={`divider-${at}`} />] : []), ...group.map(iconOf)])}
    </PanelGlass>
  );
}

/** A divider's room in the row: its line and the margins round it (icon.tsx `Divider`). */
const DIVIDER_ROOM = 1 + 2 * SPACE.xxs;

/** Each key's left edge in the row (from the panel's left), laid out as the row lays it: padding, slots and dividers, gaps between. */
export function slotLefts(groups: readonly (readonly { size: number }[])[]): number[] {
  const lefts: number[] = [];
  let x = DOCK.paddingX;
  groups.forEach((group, at) => {
    if (at > 0) x += DIVIDER_ROOM + DOCK.gap;
    for (const each of group) {
      lefts.push(x);
      x += each.size + DOCK.gap;
    }
  });
  return lefts;
}

/**
 * Andon's lamps (AN-1), a row laid out as the icons are (the same slots, the same dividers' room) under them, so each
 * lamp lies behind its own key and never over a neighbour's tile; clipped to the panel, and a lamp that reaches into
 * the panel's rounded corners cut to its shape (Metal clips a rectangle). A lamp stays put while its icon magnifies and
 * lifts: it grows with the tile, from the Dock's foot.
 */
function DockLamps({ groups, magnifyAt }: { groups: readonly (readonly Key[])[]; magnifyAt: number | null }) {
  const mode = useDark() ? "dark" : "light";
  const [row, setRow] = useState<{ width: number; height: number } | null>(null);
  const sized = groups.map((group) => group.map((key) => ({ key, size: magnifiedSize(DOCK.icon, magnified(key.index, magnifyAt)) })));
  const lefts = slotLefts(sized);
  const slot = ({ key, size }: { key: Key; size: number }, at: number) => {
    const top = DOCK.paddingTop + DOCK.icon - size;
    const clip = row ? { x: -(lefts[at] ?? 0), y: -top, width: row.width, height: row.height, radius: GLASS.dock.radius } : undefined;
    return (
      <View key={key.key} style={{ width: size, height: DOCK.icon, position: "relative" }}>
        <View style={{ position: "absolute", left: 0, top: DOCK.icon - size, width: size, height: size }}>
          <KeyLamps state={key.state} place="dock" side={size} colour={appColour(key.icon, mode, key.appId)} clip={clip} />
        </View>
      </View>
    );
  };
  let at = 0;
  return (
    <View
      onLayout={(bounds) =>
        setRow((now) => (now?.width === bounds.width && now.height === bounds.height ? now : { width: bounds.width, height: bounds.height }))
      }
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        overflow: "hidden",
        borderRadius: GLASS.dock.radius,
        flexDirection: "row",
        alignItems: "flex-start",
        gap: DOCK.gap,
        paddingLeft: DOCK.paddingX,
        paddingRight: DOCK.paddingX,
        paddingTop: DOCK.paddingTop,
      }}
    >
      {sized.flatMap((group, index) => [...(index > 0 ? [<Divider key={`divider-${index}`} hidden />] : []), ...group.map((each) => slot(each, at++))])}
    </View>
  );
}

/** The panel itself: thin glass round the row, ringed pink while a card asks (CP-5). */
function PanelGlass({
  asking,
  slid,
  onPanel,
  onOptions,
  children,
}: {
  asking: boolean;
  slid: SlideState;
  onPanel?: ((bounds: Bounds) => void) | undefined;
  onOptions(x: number): void;
  children: ReactNode;
}) {
  const { attentionMark } = useColors();
  return (
    <Frosted
      level="thin"
      testID="dock-panel"
      onContextMenu={(event) => onOptions(event.x)}
      {...(onPanel ? { onLayout: onPanel } : {})}
      // Past the Dock's edge Metal reports nothing more, not even the release.
      style={{
        opacity: panelOpacity(slid),
        flexDirection: "row",
        alignItems: "flex-start",
        gap: DOCK.gap,
        paddingLeft: DOCK.paddingX,
        paddingRight: DOCK.paddingX,
        paddingTop: DOCK.paddingTop,
        paddingBottom: DOCK.paddingBottom,
        borderRadius: GLASS.dock.radius,
        // The rim and hairline are the glass's own; only a card asking draws an edge (CP-7).
        ...(asking ? { borderWidth: ASK_RIM.width, borderColor: attentionMark } : {}),
      }}
    >
      {children}
    </Frosted>
  );
}
