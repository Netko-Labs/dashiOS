/**
 * An applet in a list, on the one row (item-row.tsx): its icon, its name with
 * Dashi's reviewed seal and "For this computer", what it does, who made it or
 * its state, and its action (Get, Open, Update).
 */

import { Chip, Group, SPACE } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { useSyncExternalStore } from "react";
import type { StoreApplet } from "../../../../src/shared/applet-store/index.ts";
import { chipLine, StateChip } from "../chip.tsx";
import { CHECK_MARK } from "../glyphs.ts";
import { SectionHeader } from "../heading.tsx";
import { useSelected } from "../hooks.ts";
import { ItemRow, ROW, Whole } from "../item-row.tsx";
import { ReviewedSeal } from "../marks.tsx";
import { appletOperation, type Operation } from "../model.ts";
import { AppIcon, useActions } from "../parts.tsx";
import { useServices } from "../services.ts";
import type { AppletState } from "./store.ts";
import { appletChip, inMenuBar } from "./words.ts";

export function useAppletState(): AppletState {
  const { applets } = useServices();
  return useSyncExternalStore(applets.subscribe, applets.getSnapshot);
}

/** The change running or waiting for applet `id`, re-rendering only when it changes. */
export function useAppletOperation(id: string): Operation | undefined {
  const { store } = useServices();
  return useSelected(
    store,
    (state) => appletOperation(state.operations, id),
    (operation) => (operation ? `${operation.key}:${operation.status}:${operation.progress?.fraction ?? ""}` : ""),
  );
}

/** The state (Get, Open, Update, its progress) for `entry`, with what pressing it does. On a row, an installed applet with an item in the menu bar gets Open: its popover or window (D1583). */
export function AppletAction({ entry, testID, wide }: { entry: StoreApplet; testID: string; wide?: boolean }) {
  const { applets } = useServices();
  const actions = useActions();
  useAppletState();
  const operation = useAppletOperation(entry.manifest.id);
  const chip = appletChip(applets.status(entry), operation, applets.needsConsent(entry));
  const opens = !wide && chip.kind === "installed" && inMenuBar(entry);
  return (
    <StateChip
      chip={opens ? { kind: "open" } : chip}
      testID={testID}
      wide={wide}
      onPress={() => (opens ? actions.openAppletItem(entry.manifest.id) : actions.getApplet(entry))}
      {...(operation ? { onCancel: () => actions.cancel(operation.key) } : {})}
    />
  );
}

/** "For this computer", a pill on the success wash beside the name: good news, not a selection (D1585). */
export function ForHere() {
  return (
    <Whole>
      <Chip label="For this computer" tone="success" washed glyph={CHECK_MARK} testID="for-here" />
    </Whole>
  );
}

export function AppletRow({ entry }: { entry: StoreApplet }) {
  const actions = useActions();
  const { applets } = useServices();
  useAppletState();
  const { manifest } = entry;
  const status = applets.status(entry);
  const here = manifest.when !== undefined && applets.fitsHere(entry) === true;
  const chip = appletChip(status, undefined, false);
  // An added catalog's applet says whose list it is on first, where a long summary can't cut it off (never Dashi's review mark).
  const maker = `${entry.from.builtIn ? "" : `From ${entry.from.name} · `}${manifest.author.name}`;
  const installed = "installed" in status ? status.installed.manifest.version : null;
  const state = chip.kind === "installed" ? ["Installed", installed].filter(Boolean).join(" · ") : chipLine(chip);
  return (
    <ItemRow
      testID={`applet:${manifest.id}`}
      openTestID={`applet:${manifest.id}:open`}
      onOpen={() => actions.openApplet(manifest.id)}
      icon={<AppIcon url={entry.icon ?? null} name={manifest.name} size={ROW.icon} source="applets" />}
      name={manifest.name}
      badges={
        <>
          {entry.reviewed && (
            <Whole>
              <ReviewedSeal size={ROW.mark} />
            </Whole>
          )}
          {here && <ForHere />}
        </>
      }
      summary={state === null ? manifest.summary : `${manifest.summary} · ${maker}`}
      line={state ?? maker}
      lineTone={chip.kind === "installed" ? "success" : "muted"}
      action={<AppletAction entry={entry} testID={`get:${manifest.id}`} />}
    />
  );
}

/** A titled group of rows; nothing when there are none. */
export function AppletGroup({ title, detail, entries, testID }: { title?: string; detail?: string; entries: readonly StoreApplet[]; testID: string }) {
  if (entries.length === 0) return null;
  return (
    <View style={{ flexShrink: 0, flexDirection: "column", gap: SPACE.m }}>
      {title !== undefined && <SectionHeader title={title} {...(detail === undefined ? {} : { detail })} />}
      <Group testID={testID}>
        {entries.map((entry) => (
          <AppletRow key={entry.manifest.id} entry={entry} />
        ))}
      </Group>
    </View>
  );
}
