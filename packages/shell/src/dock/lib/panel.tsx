/**
 * The Dock's panel (DK-1): thin glass, radius `GLASS.dock.radius`, the
 * hairline the compositor draws round it; the kept apps, then the ones
 * running that aren't, then minimized windows, then the Trash (DK-4), a
 * 1 pt divider between each group; by night over near black its glass lifts a little (lift.tsx, DK-7). No light lies behind the icons (D1390):
 * each says what it is doing by the mark under it. A card that asks rings
 * the panel pink and dims the icons (sign.ts). Each icon, and the panel's
 * glass, reports the pointer coming onto it, for the label and magnification
 * (hover.ts keeps which one).
 */

import { Frosted, GLASS, useColors, useDark } from "@dashios/ui";
import type { Bounds, PointerInfo } from "@mirinjs/metal";
import { type ReactNode, useSyncExternalStore } from "react";
import { iconPath } from "../../shared/apps/index.ts";
import { DOCK } from "../../theme.ts";
import { type Badge, entryBadge } from "../badges.ts";
import { slotKey } from "../keys.ts";
import type { DockEntry, MinimizedEntry } from "../layout.ts";
import { ASK_RIM, dockSign } from "../sign.ts";
import type { TileStore } from "../tiles.ts";
import type { Hovered } from "./hover.ts";
import { Divider, DockIcon } from "./icon.tsx";
import { AT_REST, type KeyState, keyState } from "./key-state.ts";
import { DockLift } from "./lift.tsx";
import type { Magnified } from "./magnify.ts";
import { iconRise, panelOpacity, type SlideState } from "./slide.tsx";

/** The Trash's key among the Dock's icons. */
export const TRASH_KEY = "dock:trash";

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
  /** Each icon's magnification as it is drawn now (magnify-motion.ts), by its place in the row. */
  magnifiedOf(index: number): Magnified;
  opacityOf(key: string): number;
  tiles: Pick<TileStore, "set"> | null;
  onPanel?: (bounds: Bounds) => void;
  onHover(hovered: Hovered | null, key: string): void;
  /** The pointer came onto the panel's glass, or left it. */
  onPanelHover?(inside: boolean): void;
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

/** One key in the Dock: a kept or running app, a minimized window, the Trash. */
interface Key {
  key: string;
  index: number;
  icon: string;
  running: boolean;
  state: KeyState;
  entry: DockEntry | null;
  minimized: MinimizedEntry | null;
}

/** Every key in the row's order, by group: the kept, the running, the minimized windows, the Trash. */
function keysOf(props: DockPanelProps): Key[][] {
  const { pinned, running, minimized } = props;
  const app = (entry: DockEntry, index: number, kept: boolean): Key => {
    const state = keyState(entry, props.wanting.has(entry.key));
    const runs = !kept || entry.windows.length > 0 || props.starting.has(entry.key);
    return { key: entry.key, index, icon: entry.app.icon, running: runs, state, entry, minimized: null };
  };
  const groups = [
    pinned.map((entry, index) => app(entry, index, true)),
    running.map((entry, index) => app(entry, pinned.length + index, false)),
    minimized.map(
      (each, at): Key => ({
        key: `minimized:${each.window.id}`,
        index: pinned.length + running.length + at,
        icon: each.app.icon,
        running: false,
        state: AT_REST,
        entry: null,
        minimized: each,
      }),
    ),
  ];
  if (!props.trash) return groups;
  const index = pinned.length + running.length + minimized.length;
  const icon = iconPath(props.trash.full ? "trash-full" : "trash");
  return [...groups, [{ key: TRASH_KEY, index, icon, running: false, state: AT_REST, entry: null, minimized: null }]];
}

export function DockPanel(props: DockPanelProps) {
  // A card asks (sign.ts): the icons dim under a pink rim, a sign no window can draw.
  const asking = useSyncExternalStore(dockSign.asking.subscribe, dockSign.asking.getSnapshot);
  const dim = asking ? ASK_RIM.dim : 1;
  const { slid, tiles } = props;
  const groups = keysOf(props);
  const hover = (key: string, index: number, name: string) => (hovered: boolean, bounds?: Bounds) =>
    props.onHover(hovered ? { key, index, name, bounds: bounds ?? null } : null, key);
  const look = (index: number) => ({ magnified: props.magnifiedOf(index), rise: iconRise(slid.rise, index) });
  const appIcon = (key: Key, entry: DockEntry) => {
    const kept = key.index < props.pinned.length;
    return (
      <DockIcon
        key={key.key}
        label={entry.app.name}
        icon={entry.app.icon}
        running={key.running}
        state={key.state}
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
      opacity={dim}
      onPress={props.onTrash}
      onMenu={props.onTrashMenu}
      onDrop={props.onTrashDrop}
      onHover={hover(TRASH_KEY, key.index, "Trash")}
      {...look(key.index)}
      testID="dock-trash"
    />
  );
  const iconOf = (key: Key) => (key.entry ? appIcon(key, key.entry) : key.minimized ? windowIcon(key, key.minimized) : trashIcon(key));
  const rows = groups.filter((group) => group.length > 0);
  return (
    <PanelGlass asking={asking} slid={slid} onPanel={props.onPanel} onOptions={props.onOptions} onHover={props.onPanelHover}>
      {rows.flatMap((group, at) => [...(at > 0 ? [<Divider key={`divider-${at}`} />] : []), ...group.map(iconOf)])}
    </PanelGlass>
  );
}

/** The panel itself: thin glass round the row, ringed pink while a card asks (CP-5). */
function PanelGlass({
  asking,
  slid,
  onPanel,
  onOptions,
  onHover,
  children,
}: {
  asking: boolean;
  slid: SlideState;
  onPanel?: ((bounds: Bounds) => void) | undefined;
  onOptions(x: number): void;
  onHover?: ((inside: boolean) => void) | undefined;
  children: ReactNode;
}) {
  const { attentionMark } = useColors();
  const dark = useDark();
  return (
    <Frosted
      level="thin"
      testID="dock-panel"
      onContextMenu={(event) => onOptions(event.x)}
      {...(onPanel ? { onLayout: onPanel } : {})}
      {...(onHover ? { onHoverChange: onHover } : {})}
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
        // The hairline is the glass's own; only a card asking draws an edge (CP-7).
        ...(asking ? { borderWidth: ASK_RIM.width, borderColor: attentionMark } : {}),
      }}
    >
      <DockLift dark={dark} radius={GLASS.dock.radius} />
      {children}
    </Frosted>
  );
}
