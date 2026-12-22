/**
 * Installed: every Flatpak app on the machine (the person's own and the
 * system's) on the one row, with Update when one waits, else Open (Remove…
 * is on its page), and the add-ons below them under
 * what they are (launcher extensions, then menu bar applets), from the catalog or added by hand. A change in progress is the
 * state chip, with its ×.
 */

import { EmptyState, ErrorState, Group, Loading, NoResults, SPACE } from "@dashios/ui";
import { ScrollView, View } from "@mirinjs/metal";
import { useSyncExternalStore } from "react";
import { formatBytes, type InstalledApp } from "../../../src/shared/software/index.ts";
import { ADD_ON_HEADINGS, ADD_ON_KINDS, type AddOnKind, InstalledApplets, kindOfInstalled } from "./applets/pages.tsx";
import { useAppletState } from "./applets/rows.tsx";
import { useCatalog } from "./catalog-hooks.ts";
import { StateChip } from "./chip.tsx";
import { INSTALLED } from "./glyphs.ts";
import { SectionHeader } from "./heading.tsx";
import { useAppState, useInstalledIcon } from "./hooks.ts";
import { InstalledPackages } from "./installed-packages.tsx";
import { ItemRow, ROW } from "./item-row.tsx";
import { type Chip, whereInstalled } from "./model.ts";
import { AppIcon, useActions } from "./parts.tsx";
import { appMenuItems, rowMenu } from "./row-menu.ts";
import { useServices } from "./services.ts";

export function InstalledRow({ app }: { app: InstalledApp }) {
  const actions = useActions();
  const { copyText } = useServices();
  const status = useAppState(app.id);
  const icon = useInstalledIcon(app);
  const detail = [app.size === null ? null : formatBytes(app.size), whereInstalled(app)].filter((part): part is string => !!part).join(" · ");
  // One action (D1584): Update when one waits, else Open; Remove… is on its page and in the File menu.
  const chip: Chip =
    status.kind === "busy" ? { kind: "busy", operation: status.operation } : status.kind === "update" ? { kind: "update", asks: false } : { kind: "open" };
  return (
    <ItemRow
      testID={`installed:${app.id}`}
      openTestID={`installed:${app.id}:open-page`}
      onOpen={() => actions.openApp(app.id)}
      icon={<AppIcon file={icon.file} url={icon.url} name={app.name} size={ROW.icon} />}
      name={app.name}
      summary={detail}
      line={app.version ? `Installed · ${app.version}` : "Installed"}
      lineTone="success"
      onMenu={(point) => rowMenu.open(point, appMenuItems(app, status, actions, copyText))}
      action={
        <StateChip
          chip={chip}
          testID={status.kind === "busy" ? `installed:${app.id}:chip` : chip.kind === "update" ? `update:${app.id}` : `open:${app.id}`}
          onPress={() => (status.kind === "update" ? actions.update(app, app.name) : actions.launch(app.id))}
          {...(status.kind === "busy" ? { onCancel: () => actions.cancel(status.operation.key) } : {})}
        />
      }
    />
  );
}

/** How many add-ons of each kind match `needle`. */
function addOnCounts(applets: ReturnType<typeof useAppletState>, needle: string): Record<AddOnKind, number> {
  const hit = (words: string) => needle === "" || words.toLowerCase().includes(needle);
  const counts: Record<AddOnKind, number> = { extensions: 0, applets: 0, widgets: 0 };
  for (const applet of applets.installed) if (hit(`${applet.manifest.name} ${applet.manifest.id}`)) counts[kindOfInstalled(applet)]++;
  counts.applets += applets.unreadable.filter((applet) => hit(`${applet.name ?? ""} ${applet.id}`)).length;
  return counts;
}

export function Installed({ query }: { query: string }) {
  const { store } = useServices();
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const applets = useAppletState();
  const needle = query.trim().toLowerCase();
  const catalog = useCatalog();
  const hasPackages =
    catalog?.entries.some(
      (entry) =>
        entry.kind === "app" &&
        (needle === "" || entry.name.toLowerCase().includes(needle)) &&
        entry.offers.some((offer) => offer.kind === "rpm" && offer.installed && !offer.cameWithSystem && !offer.dependency),
    ) ?? false;
  if (state.installed === null && state.hasFlatpak) return <Loading label="Looking at your apps…" />;
  const apps = [...(state.installed ?? [])]
    .filter((app) => needle === "" || app.name.toLowerCase().includes(needle) || app.id.toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name));
  const counts = addOnCounts(applets, needle);
  const appletCount = counts.extensions + counts.applets + counts.widgets;
  if (apps.length === 0 && appletCount === 0 && !hasPackages) {
    if (needle !== "") return <NoResults query={query} />;
    if (!state.hasFlatpak || state.installedError) {
      return (
        <ErrorState
          testID="installed-empty"
          title={state.hasFlatpak ? "Your apps couldn’t be listed" : "Flatpak isn’t installed"}
          message={state.installedError ?? "Packages installs Flathub’s apps with Flatpak. Install the flatpak package, then open Packages again."}
        />
      );
    }
    return (
      <EmptyState testID="installed-empty" glyph={INSTALLED} title="No apps installed yet" message="Apps and applets you get from Discover show up here." />
    );
  }
  return (
    <ScrollView testID="installed" style={{ flex: 1, flexDirection: "column", gap: SPACE.inset, padding: SPACE.sheet }}>
      {apps.length > 0 && appletCount > 0 && <SectionHeader title="Apps" />}
      {apps.length > 0 && (
        <Group testID="installed-list">
          {apps.map((app) => (
            <InstalledRow key={`${app.installation}:${app.id}`} app={app} />
          ))}
        </Group>
      )}
      <InstalledPackages needle={needle} />
      {ADD_ON_KINDS.map((kind) =>
        counts[kind] > 0 ? (
          <View key={kind} style={{ flexDirection: "column", gap: SPACE.inset }}>
            <SectionHeader title={ADD_ON_HEADINGS[kind]} />
            <InstalledApplets needle={needle} kind={kind} />
          </View>
        ) : null,
      )}
    </ScrollView>
  );
}
