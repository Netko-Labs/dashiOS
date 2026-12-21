/**
 * Control Center (docs/design.html, "Control Center"): a 344-wide panel of
 * tiles in the person's own layout (layout.ts, layout-store.ts), with no
 * header (the date is the menu bar clock's). A tile's page grows out of the
 * tile (page-parts.tsx). Right-click turns the panel into its own editor
 * (edit mode: remove, resize, drag, Add; Cancel throws the session's edits
 * away). From the keyboard: the arrows move between tiles, Space toggles,
 * Return opens, ⇧ and an arrow move a slider, Esc goes back or closes; in
 * edit mode ⌥ and an arrow move the tile, Space resizes it, ⌫ removes it.
 * On a tile's page ↑ and ↓ move between its rows and Space or Return
 * presses one (page-keys.ts), with the same ring. Hung under the bar it is
 * regular glass, radius 28 (DE-4, D781): its tiles and rows fills, an off
 * knob the glass edge; embedded in Settings it is the window's card.
 */

import { Button, Frosted, glyphs, pill, SHADOW, SPACE, useControlColors } from "@dashios/ui";
import { type KeyDownInfo, View, type ViewProps, type ViewStyle } from "@mirinjs/metal";
import { useEffect, useState } from "react";
import type { BluetoothStore } from "../bluetooth/store.ts";
import type { KeepAwakeSource } from "../keepawake/types.ts";
import type { Laptop } from "../laptop/start.ts";
import type { FlagsStore } from "../shared/control-center/index.ts";
import { useGlassPanelEdge } from "../shared/glass/index.ts";
import type { AppMixer, SoundStore } from "../sound/index.ts";
import type { MonitorLights } from "../system/monitor-lights.ts";
import type { SystemStore } from "../system/store.ts";
import type { WifiStore } from "../wifi/store.ts";
import type { WifiNetwork } from "../wifi/types.ts";
import { type AppletTileSource, isAppletTile } from "./applet-tiles.ts";
import { type ControlPage, isThere } from "./catalog.ts";
import { type Controls, useControls } from "./controls.tsx";
import type { DeviceStore } from "./devices.ts";
import { frameOf, GRID, type Layout, moveItem, nextSize, pack, removeItem, shown } from "./layout.ts";
import { type LayoutStore, useLayout } from "./layout-store.ts";
import { PanelEditor } from "./lib/edit.tsx";
import { ControlGrid } from "./lib/grid.tsx";
import { PageView } from "./lib/pages.tsx";
import { panelKey } from "./lib/panel-keys.ts";
import type { NowPlayingSource } from "./lib/snapshot.ts";
import { PageOrigin } from "./page-parts.tsx";
import { PageKeysContext, usePageKeys } from "./page-stops.ts";

export const CONTROL_CENTER_PANEL = { width: GRID.width, padding: GRID.padding, gap: GRID.gap } as const;

export interface ControlCenterProps {
  flags: FlagsStore;
  devices: DeviceStore;
  system: SystemStore;
  wifi: WifiStore;
  sound: SoundStore;
  /** The apps' sound (sound/apps/): the Sound page's apps and who uses the microphone. */
  mixer?: AppMixer;
  bluetooth: BluetoothStore;
  /** The laptop's power modes, keyboard light and graphics card; their tiles show only on laptops. */
  laptop?: Laptop;
  /** The person's layout, per machine. */
  layout: LayoutStore;
  /** Applets' controls (applets/controls.ts). */
  applets?: AppletTileSource;
  /** What a player plays (the widgets' MPRIS source); without it there is no Now Playing tile (CC-7). */
  media?: NowPlayingSource;
  /** Keep Awake (keepawake/): its tile and page; without it there is neither. */
  keepAwake?: KeepAwakeSource;
  /** The charge limit in percent now; null without one (the battery row's tick). */
  chargeLimit?: () => number | null;
  /** The monitors Dashi dims over DDC/CI (the Display slider and page, CC-5). */
  screens?: MonitorLights;
  /** The screen it opened on: its Display slider dims that one. */
  screen?: string;
  page: ControlPage;
  onPage: (page: ControlPage) => void;
  /** A network was picked on the Wi-Fi page. */
  onJoin: (network: WifiNetwork) => void;
  onLock: () => void;
  /** The battery row: the battery panel. */
  onBattery?: () => void;
  /** A page's "… Settings": System Settings at that pane. */
  onSettings?: (pane: string) => void;
  onClose: () => void;
  /**
   * Settings › Control Center: the panel as an editor in a window, always
   * editing, in the flow of the page (not on the popover surface). The
   * window's keys reach it as the panel's do; Done saves, and Done, Cancel
   * and Esc close it (`onClose`).
   */
  embedded?: boolean;
}

/** The panel's card: hung under the bar's right end (on glass, which fills it), or, embedded in Settings, in the page. */
function panelStyle(embedded: boolean, surface: string, edge: ReturnType<typeof useGlassPanelEdge>): ViewStyle {
  return {
    width: GRID.width,
    flexDirection: "column",
    borderRadius: GRID.radius,
    ...(embedded ? { padding: GRID.padding, backgroundColor: surface } : { shadow: SHADOW.xl, ...edge }),
  };
}

function editHandlers(draft: Layout | null, controls: Controls, setDraft: (next: Layout) => void) {
  return draft
    ? {
        onRemove: (id: string) => setDraft(removeItem(draft, id)),
        onResize: (id: string) => setDraft(nextSize(draft, id, controls.sizesOf(id))),
        onMove: (id: string, over: string) => setDraft(moveItem(draft, id, over)),
      }
    : null;
}

function useRefresh(props: ControlCenterProps) {
  const { page, embedded } = props;
  useEffect(() => {
    void props.devices.refresh();
    void props.system.refresh("network");
  }, [props.devices, props.system]);

  useEffect(() => {
    if (!embedded && page === "main") void props.sound.refresh();
  }, [props.sound, embedded, page]);
}

export function ControlCenterPanel(props: ControlCenterProps) {
  const { page, onPage, onClose, embedded = false } = props;
  const colors = useControlColors();
  const edge = useGlassPanelEdge(GRID.padding);
  const saved = useLayout(props.layout);
  /** The layout being edited; null outside edit mode. */
  const [editDraft, setDraft] = useState<Layout | null>(null);
  // Embedded, the panel is always editing: what is saved until something changes.
  const draft = editDraft ?? (embedded ? saved : null);
  /** The tile the keyboard is on; its ring shows once the keyboard was used. */
  const [focus, setFocus] = useState<string | null>(null);
  /** Where the tile whose page is open was, for the page to grow from. */
  const [origin, setOrigin] = useState<{ left: number; top: number; width: number } | null>(null);
  const controls = useControls(props);
  /** A page's rows by the keyboard (page-parts.tsx `usePageKeys`). */
  const { pageKeys, pageKey } = usePageKeys(page);

  useRefresh(props);
  const layout = draft ?? saved;
  const here = (id: string): boolean => (isAppletTile(id) ? controls.applet(id) !== undefined : isThere(id, controls.snapshot));
  const placed = pack(shown(layout, here));
  const editing = draft !== null;

  const openPage = (id: string, next: ControlPage): void => {
    const tile = placed.find((each) => each.id === id);
    setOrigin(tile ? frameOf(tile, placed) : null);
    onPage(next);
  };

  const key = (event: KeyDownInfo): void =>
    panelKey({ page, embedded, draft, focus, placed, controls, pageKey, onPage, onClose, setDraft, setFocus, openPage }, event);

  // Hung under the bar it wears regular glass; embedded, the window's ground.
  const Card = embedded ? View : GlassCard;
  const panel = (
    <Card
      occlude
      testID="control-center"
      onWindowKeyDown={key}
      onContextMenu={() => {
        if (page === "main" && !draft) setDraft(saved);
      }}
      style={panelStyle(embedded, colors.surface, edge)}
    >
      {page !== "main" ? (
        <PageOrigin.Provider value={origin}>
          <PageKeysContext.Provider value={pageKeys}>
            <PageView page={page} props={props} controls={controls} onBack={() => onPage("main")} />
          </PageKeysContext.Provider>
        </PageOrigin.Provider>
      ) : (
        <>
          <ControlGrid
            placed={placed}
            focused={focus}
            editing={editHandlers(draft, controls, setDraft)}
            renderTile={(tile, frame) => controls.render(tile, frame, editing, (next) => openPage(tile.id, next))}
          />
          {draft && <PanelEditor draft={draft} layout={props.layout} controls={controls} embedded={embedded} setDraft={setDraft} onClose={onClose} />}
        </>
      )}
    </Card>
  );
  if (embedded) return panel;
  return (
    <View style={{ position: "absolute", right: SPACE.m, top: SPACE.xs, alignItems: "center", gap: SPACE.button }}>
      {panel}
      {!draft && page === "main" && (
        <Frosted level="regular" style={{ borderRadius: pill(EDIT_HEIGHT) }}>
          <Button testID="cc-edit-controls" label="Edit controls" look="inks" glyph={glyphs.COMPOSE} onPress={() => setDraft(saved)} />
        </Frosted>
      )}
    </View>
  );
}

const EDIT_HEIGHT = 32;

/** The panel's glass: regular (DE-4). */
function GlassCard(props: ViewProps) {
  return <Frosted level="regular" {...props} />;
}
