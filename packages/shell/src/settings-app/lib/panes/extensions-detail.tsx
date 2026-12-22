/**
 * One extension in Settings › Extensions (extensions.tsx): its header (icon,
 * name, kind · maker · version · how it came, Settings…), where it shows
 * (on or off where it is, and which of its tiles are in Quick controls:
 * they moved here from that pane, D1563), what it can reach (one switch per
 * permission, in plain words, saying which ask for the password: off is
 * refused from that moment, on asks again as the first install did), its
 * updates, and Remove…, confirmed in place (SE-12). Dashi's own has no
 * Remove… and updates with Dashi.
 */

import { join } from "node:path";
import { type InstalledApplet, launcherOnly } from "@dashios/sdk";
import { SPACE, TYPE, useColors, WEIGHT } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { useState, useSyncExternalStore } from "react";
import { kindOf, placesOf } from "../../../applets/manage.ts";
import { type AppletTile, appletTileKey, type ControlCenterProps, useLayout } from "../../../control-center/index.ts";
import { AppIcon, iconPath } from "../../../shared/apps/index.ts";
import { Button, Caption, Group } from "../../../shared/cards/index.ts";
import { hasSettings } from "../../../shared/extension-settings/index.ts";
import { PackageTile } from "../../../shared/icons/index.ts";
import { Switch } from "../../ui.tsx";
import { bylineOf, DETAIL_WORDS, reachRows, tilesWords } from "../extensions-words.ts";
import { Row as Item } from "../row.tsx";
import type { ExtensionsPaneSource } from "./extensions.tsx";
import { ConfirmDelete } from "./parts.tsx";

/** The header's icon, and its name's line under the 20 title. */
export const EXTENSION_HEADER = { icon: 56 } as const;

/** Dashi's own extensions wear Dashi's icons for them (shell/icons); another's is its manifest's, else the generic package (D1601). */
const OWN_ICONS: Readonly<Record<string, string>> = { "dev.dashi.github": "github", "dev.dashi.emoji": "emoji" };

export function ExtensionIcon({ applet, size }: { applet: InstalledApplet; size: number }) {
  const own = OWN_ICONS[applet.manifest.id];
  const source = own ? iconPath(own) : applet.manifest.icon ? join(applet.dir, applet.manifest.icon) : null;
  return source === null ? <PackageTile size={size} /> : <AppIcon source={source} style={{ width: size, height: size }} />;
}

/** Quick controls' layout and its applet tiles (Settings' own, as Quick controls' pane has them); null before the menus start. */
export type ExtensionControls = Pick<ControlCenterProps, "layout" | "applets"> | null;
type Controls = ExtensionControls;

const NO_TILE_LIST: readonly AppletTile[] = [];
const NO_TILES = { subscribe: () => () => {}, getSnapshot: () => NO_TILE_LIST };

function Header({ applet, source }: { applet: InstalledApplet; source: ExtensionsPaneSource }) {
  const colors = useColors();
  const { manifest } = applet;
  return (
    <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", gap: SPACE.button }}>
      <ExtensionIcon applet={applet} size={EXTENSION_HEADER.icon} />
      <View style={{ flex: 1, minWidth: 0, flexDirection: "column", gap: SPACE.px }}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.title.size, lineHeight: TYPE.title.line, fontWeight: WEIGHT.semibold, color: colors.text }}>
          {manifest.name}
        </Text>
        <Text style={{ fontSize: TYPE.panel.detail.size, lineHeight: TYPE.panel.detail.line, color: colors.textMuted }}>
          {bylineOf(applet, kindOf(manifest))}
        </Text>
      </View>
      {hasSettings(applet) && <Button testID="extension:settings" label="Settings…" onPress={() => source.openSettings(applet)} />}
    </View>
  );
}

/** Which of its tiles are in Quick controls, each added or taken out here. */
function Tiles({ applet, controls }: { applet: InstalledApplet; controls: NonNullable<Controls> }) {
  const layout = useLayout(controls.layout);
  const [open, setOpen] = useState(false);
  const colors = useColors();
  const tiles = useSyncExternalStore(controls.applets?.subscribe ?? NO_TILES.subscribe, controls.applets?.getSnapshot ?? NO_TILES.getSnapshot);
  const { id, controls: declared } = { id: applet.manifest.id, controls: applet.manifest.controls };
  const keys = declared.map((control) => appletTileKey(id, control.id));
  const added = keys.map((key) => layout.some((item) => item.id === key));
  const words = tilesWords(
    declared.map((control) => control.title),
    added,
  );
  const toggle = (key: string, on: boolean): void => {
    const size = tiles.find((tile) => tile.key === key)?.sizes[0] ?? "wide";
    controls.layout.set(on ? [...layout.filter((item) => item.id !== key), { id: key, size }] : layout.filter((item) => item.id !== key));
  };
  return (
    <>
      <Item label={DETAIL_WORDS.tiles} detail={words.detail} testID="extension:tiles">
        <View
          focusable
          accessibilityRole="button"
          accessibilityLabel={`${words.count}, show them`}
          testID="extension:tiles:open"
          onPress={() => setOpen((now) => !now)}
        >
          <Text style={{ fontSize: TYPE.panel.detail.size, color: colors.textMuted }}>{`${words.count} ${open ? "⌄" : "›"}`}</Text>
        </View>
      </Item>
      {open &&
        declared.map((control, at) => (
          <Item key={control.id} label={control.title} testID={`extension:tile:${control.id}`}>
            <Switch testID={`extension:tile:${control.id}:on`} on={added[at] === true} onChange={(on) => toggle(keys[at] ?? "", on)} />
          </Item>
        ))}
    </>
  );
}

function WhereItShows({ applet, source, controls }: { applet: InstalledApplet; source: ExtensionsPaneSource; controls: Controls }) {
  const { manifest } = applet;
  const places = placesOf(manifest);
  const on = applet.record.disabled === undefined;
  const pulled = applet.record.disabled?.reason === "pulled";
  const setOn = (next: boolean): void => source.managed.setOn(manifest.id, next);
  const granted = !(applet.record.withheld ?? []).includes("controls") && manifest.permissions.some((each) => each.kind === "controls");
  const commands = manifest.commands.map((command) => command.title);
  return (
    <View style={{ flexShrink: 0, flexDirection: "column" }}>
      <Caption above>Where it shows</Caption>
      <Group testID="extension:where">
        {places.includes("menu-bar") && !launcherOnly(manifest) && (
          <Item label={DETAIL_WORDS.menuBar} detail={pulled ? "Turned off: it was pulled from its catalog" : manifest.summary} testID="extension:menu-bar">
            <Switch testID="extension:menu-bar:on" on={on} disabled={pulled} onChange={setOn} />
          </Item>
        )}
        {places.includes("launcher") && (
          <Item label={DETAIL_WORDS.launcher} detail={commands.length > 0 ? commands.join(" · ") : manifest.summary} testID="extension:launcher">
            {launcherOnly(manifest) ? <Switch testID="extension:launcher:on" on={on} disabled={pulled} onChange={setOn} /> : null}
          </Item>
        )}
        {places.includes("widgets") && (
          <Item
            label={DETAIL_WORDS.widgets}
            detail={(manifest.widgets ?? []).map((widget) => widget.title).join(" · ") || manifest.summary}
            testID="extension:widgets"
          />
        )}
        {controls && granted && manifest.controls.length > 0 && <Tiles applet={applet} controls={controls} />}
      </Group>
    </View>
  );
}

function Reach({ applet, source }: { applet: InstalledApplet; source: ExtensionsPaneSource }) {
  const rows = reachRows(applet);
  const id = applet.manifest.id;
  return (
    <View style={{ flexShrink: 0, flexDirection: "column" }}>
      <Caption above>What it can reach</Caption>
      <Group testID="extension:reach">
        {rows.length === 0 ? (
          <Item label={DETAIL_WORDS.nothing} />
        ) : (
          rows.map((row) => (
            <Item key={row.name} label={row.title} detail={row.detail} testID={`extension:reach:${row.name}`}>
              <Switch
                testID={`extension:reach:${row.name}:on`}
                on={row.on}
                onChange={(on) => (on ? void source.managed.giveBack(id, row.name) : source.managed.takeBack(id, row.name))}
              />
            </Item>
          ))
        )}
      </Group>
    </View>
  );
}

function Updates({ applet, source }: { applet: InstalledApplet; source: ExtensionsPaneSource }) {
  const own = applet.record.firstParty === true;
  return (
    <View style={{ flexShrink: 0, flexDirection: "column" }}>
      <Caption above>Updates</Caption>
      <Group testID="extension:updates">
        {own ? (
          <Item label={DETAIL_WORDS.withDashi} detail={DETAIL_WORDS.withDashiDetail} testID="extension:updates:dashi" />
        ) : (
          <Item label={DETAIL_WORDS.automatic} detail={DETAIL_WORDS.automaticDetail} testID="extension:auto-update">
            <Switch
              testID="extension:auto-update:on"
              on={applet.record.autoUpdate !== false}
              onChange={(on) => source.managed.setAutoUpdate(applet.manifest.id, on)}
            />
          </Item>
        )}
      </Group>
    </View>
  );
}

export function ExtensionDetail({ applet, source, controls }: { applet: InstalledApplet; source: ExtensionsPaneSource; controls: Controls }) {
  const colors = useColors();
  const [asking, setAsking] = useState(false);
  return (
    <View testID={`extension-detail:${applet.manifest.id}`} style={{ flexDirection: "column", gap: SPACE.inset }}>
      <Header applet={applet} source={source} />
      <WhereItShows applet={applet} source={source} controls={controls} />
      <Reach applet={applet} source={source} />
      <Updates applet={applet} source={source} />
      {applet.record.firstParty !== true && (
        <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: SPACE.m }}>
          {asking && <Text style={{ fontSize: TYPE.panel.detail.size, color: colors.textMuted }}>What it saved stays.</Text>}
          <ConfirmDelete
            testID="extension:remove"
            verb={`Remove ${applet.manifest.name}`}
            onAsking={setAsking}
            onDelete={() => source.managed.remove(applet.manifest.id)}
          />
        </View>
      )}
    </View>
  );
}
