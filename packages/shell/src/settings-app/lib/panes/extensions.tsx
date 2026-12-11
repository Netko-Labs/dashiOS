/**
 * Settings › Extensions (the approved board, Extensions.dc.html; design.html
 * SE-20): every menu bar applet, launcher extension and widget you added,
 * Dashi's own (GitHub, Emoji) among them. A line with the way to Packages and
 * the filter on top; the list beside the chosen one's detail
 * (extensions-detail.tsx). Each row is its icon on its squircle, its name,
 * its kind and maker, and its switch: off, it doesn't run at all and stays
 * installed. A `dashi://settings/extensions?item=<id>` link (Packages'
 * "Manage in Settings › Extensions") opens the pane on that one.
 */

import type { InstalledApplet } from "@dashi/applet";
import { RADIUS, rowLook, SPACE, TextLink, TYPE, useColors, useDark, WEIGHT } from "@dashi/ui";
import { Text, View } from "@mirinjs/metal";
import { useContext, useEffect, useState, useSyncExternalStore } from "react";
import { kindOf, type ManagedExtensions, placesOf } from "../../../applets/manage.ts";
import { Caption, Group } from "../../../shared/cards/index.ts";
import { SpotContext } from "../../spot.tsx";
import { Choices, Page, Switch } from "../../ui.tsx";
import { type ExtensionFilter, FILTERS, listLine } from "../extensions-words.ts";
import { type ExtensionControls, ExtensionDetail, ExtensionIcon } from "./extensions-detail.tsx";

/** What the pane reads and changes (boot/settings.ts gives it). */
export interface ExtensionsPaneSource {
  managed: Pick<ManagedExtensions, "subscribe" | "getSnapshot" | "setOn" | "takeBack" | "giveBack" | "setAutoUpdate" | "remove">;
  /** Its Settings… sheet (its accounts and preferences), on a surface of its own. */
  openSettings(applet: InstalledApplet): void;
  /** Packages, on its Menu bar applets page. */
  openPackages(): void;
}

/** The list's column, the icon on a row, and a row's least height (the board's, in Settings' narrower window). */
export const EXTENSIONS_LIST = { width: 264, icon: 28, row: 48 } as const;

const NO_LIST: readonly InstalledApplet[] = [];
const NONE = { subscribe: () => () => {}, getSnapshot: () => NO_LIST };

/** Whether `applet` is under `filter`. */
export const underFilter = (applet: InstalledApplet, filter: ExtensionFilter): boolean => filter === "all" || placesOf(applet.manifest).includes(filter);

function ListRow({ applet, chosen, onChoose, onSwitch }: { applet: InstalledApplet; chosen: boolean; onChoose: () => void; onSwitch: (on: boolean) => void }) {
  const look = rowLook(useColors(), chosen);
  // By night the chosen row is a solid fill (CO-9): its switch goes lit, so an on switch doesn't vanish into it.
  const dark = useDark();
  const lit = chosen && dark;
  const { manifest } = applet;
  const pulled = applet.record.disabled?.reason === "pulled";
  return (
    <View
      testID={`extension:${manifest.id}`}
      focusable
      accessibilityRole="option"
      accessibilityLabel={manifest.name}
      accessibilityState={{ selected: chosen }}
      onPress={onChoose}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.inset,
        minHeight: EXTENSIONS_LIST.row,
        paddingHorizontal: SPACE.inset,
        paddingVertical: SPACE.s,
        borderRadius: RADIUS.control,
        backgroundColor: look.ground,
        hoverBackgroundColor: look.hover,
      }}
    >
      <ExtensionIcon applet={applet} size={EXTENSIONS_LIST.icon} />
      <View style={{ flex: 1, minWidth: 0, flexDirection: "column", gap: SPACE.px }}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.panel.name.size, fontWeight: WEIGHT.semibold, color: look.ink }}>
          {manifest.name}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: TYPE.panel.detail.size, color: look.quiet }}>
          {listLine(applet, kindOf(manifest))}
        </Text>
      </View>
      <Switch testID={`extension:${manifest.id}:on`} on={applet.record.disabled === undefined} disabled={pulled} lit={lit} onChange={onSwitch} />
    </View>
  );
}

/** The one asked for by a link (`dashi://settings/extensions?item=<id>`), as it comes. */
function useAskedFor(choose: (id: string) => void): void {
  const spots = useContext(SpotContext);
  const focus = spots?.focus;
  const target = useSyncExternalStore(focus?.subscribe ?? NONE.subscribe, focus?.getSnapshot ?? (() => null));
  useEffect(() => {
    if (target?.pane !== "extensions") return;
    choose(target.row);
    focus?.clear(target.serial);
  }, [target, focus, choose]);
}

function Intro({ filter, onFilter, openPackages }: { filter: ExtensionFilter; onFilter: (next: ExtensionFilter) => void; openPackages: () => void }) {
  const colors = useColors();
  return (
    <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.page, flexWrap: "wrap" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.xs, flexShrink: 1, flexWrap: "wrap" }}>
        <Text style={{ fontSize: TYPE.panel.body.size, color: colors.textMuted }}>Menu bar applets, launcher extensions and widgets you added.</Text>
        <TextLink look="panel" testID="extensions:packages" label="Get more in Packages" onPress={openPackages} />
      </View>
      <Choices testID="extensions:filter" options={FILTERS} value={filter} onChange={onFilter} />
    </View>
  );
}

export function ExtensionsPane({ source, controls }: { source: ExtensionsPaneSource | null; controls: ExtensionControls }) {
  const managed = source?.managed ?? null;
  const list = useSyncExternalStore(managed?.subscribe ?? NONE.subscribe, managed?.getSnapshot ?? NONE.getSnapshot);
  const [filter, setFilter] = useState<ExtensionFilter>("all");
  const [chosenId, setChosenId] = useState<string | null>(null);
  useAskedFor(setChosenId);
  const shown = list.filter((applet) => underFilter(applet, filter));
  const chosen = shown.find((applet) => applet.manifest.id === chosenId) ?? shown[0] ?? null;
  if (!source || !managed)
    return (
      <Page title="Extensions">
        <Caption>Extensions start with the menu bar. Log out and in again to start them.</Caption>
      </Page>
    );
  return (
    <Page title="Extensions">
      <Intro filter={filter} onFilter={setFilter} openPackages={source.openPackages} />
      {shown.length === 0 ? (
        <Group testID="extensions:none">
          <Caption>{filter === "all" ? "Nothing added yet. Packages has applets, launcher extensions and widgets." : "None of this kind."}</Caption>
        </Group>
      ) : (
        <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "flex-start", gap: SPACE.xl }}>
          <View style={{ width: EXTENSIONS_LIST.width, flexShrink: 0 }}>
            <Group testID="extensions:list">
              {shown.map((applet) => (
                <ListRow
                  key={applet.manifest.id}
                  applet={applet}
                  chosen={applet.manifest.id === chosen?.manifest.id}
                  onChoose={() => setChosenId(applet.manifest.id)}
                  onSwitch={(on) => managed.setOn(applet.manifest.id, on)}
                />
              ))}
            </Group>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            {chosen && <ExtensionDetail key={chosen.manifest.id} applet={chosen} source={source} controls={controls} />}
          </View>
        </View>
      )}
    </Page>
  );
}
