/**
 * A row of the catalog on this computer in a list, on the one row
 * (item-row.tsx): an app as a card (its icon, name, summary, and the line
 * that says where it comes from: "Fedora package · also in Flathub"), a
 * command-line tool as a row of a group ("In Terminal"). The chip acts on the row's default source; its page shows the
 * others.
 */

import { Group, INK_TILE, ON_COLOUR, RADIUS, SPACE, useColors, useSurface } from "@dashios/ui";
import { Svg, View } from "@mirinjs/metal";
import { useState } from "react";
import { SquircleTile } from "../../../src/shared/icons/index.ts";
import type { CatalogEntry, Source } from "../../../src/shared/software/index.ts";
import { columnsFor } from "./cards.tsx";
import { useOfferState } from "./catalog-hooks.ts";
import { chipLine, StateChip } from "./chip.tsx";
import { TERMINAL } from "./glyphs.ts";
import { ItemRow, ROW, Whole } from "./item-row.tsx";
import { VerifiedMark } from "./marks.tsx";
import { appChip, type Chip } from "./model.ts";
import { AppIcon, useActions } from "./parts.tsx";
import { sourceLine } from "./source-words.ts";

/** The chip for a row's default source, and what pressing it does. */
function useEntryChip(entry: CatalogEntry): { chip: Chip | null; press: () => void; cancel?: () => void } {
  const actions = useActions();
  const offer = entry.offers[0];
  const { flatpak, rpm } = useOfferState(offer);
  if (!offer) return { chip: null, press: () => {} };
  if (flatpak) {
    const press = (): void => {
      if (flatpak.kind === "get") actions.install(offer.ref, entry.name);
      else if (flatpak.kind === "open") actions.launch(offer.ref);
      else if (flatpak.kind === "update") actions.update(flatpak.installed, entry.name);
    };
    return { chip: appChip(flatpak), press, ...(flatpak.kind === "busy" ? { cancel: () => actions.cancel(flatpak.operation.key) } : {}) };
  }
  if (rpm?.kind === "busy") return { chip: { kind: "busy", operation: rpm.operation }, press: () => {}, cancel: () => actions.cancel(rpm.operation.key) };
  if (rpm?.kind === "installed") {
    return entry.kind === "app" && entry.desktopId !== null
      ? { chip: { kind: "open" }, press: () => actions.openPackage(entry) }
      : { chip: { kind: "installed" }, press: () => {} };
  }
  return { chip: { kind: "get", asks: true }, press: () => actions.getPackage(entry, offer) };
}

/** A tool's smoke tile's white glyph (the terminal tools' tile, INK_TILE), as a share of the tile. */
const TOOL_GLYPH_SHARE = 0.5;

/** A tool's icon: a terminal glyph on smoke, the row's icon size. */
function ToolTile() {
  return (
    <SquircleTile size={ROW.icon} fill={INK_TILE}>
      <Svg markup={TERMINAL} size={Math.round(ROW.icon * TOOL_GLYPH_SHARE)} color={ON_COLOUR} />
    </SquircleTile>
  );
}

/** What a row says in its third line for an entry: its state when installed (and nothing to press), else where it comes from. */
function entryLine(chip: Chip | null, sources: readonly Source[], entry: CatalogEntry): { line: string; tone: "muted" | "success" } {
  const words = chip ? chipLine(chip) : null;
  return words === null ? { line: sourceLine(sources, entry), tone: "muted" } : { line: words, tone: "success" };
}

export function EntryCard({ entry, sources }: { entry: CatalogEntry; sources: readonly Source[] }) {
  const colors = useColors();
  const surface = useSurface();
  const actions = useActions();
  const { chip, press, cancel } = useEntryChip(entry);
  const icon = entry.icon?.startsWith("/") ? { file: entry.icon } : { url: entry.icon };
  const { line, tone } = entryLine(chip, sources, entry);
  return (
    <View
      testID={`entry:${entry.key}`}
      accessibilityRole="listitem"
      style={{
        minWidth: 0,
        borderRadius: RADIUS.card,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: colors.separator,
        hoverBackgroundColor: colors.tileHover,
      }}
    >
      <ItemRow
        testID={`entry-row:${entry.key}`}
        openTestID={`entry-open:${entry.key}`}
        onOpen={() => actions.openEntry(entry.key)}
        icon={<AppIcon {...icon} name={entry.name} size={ROW.icon} />}
        name={entry.name}
        badges={
          entry.offers[0]?.verified ? (
            <Whole>
              <VerifiedMark size={ROW.mark} />
            </Whole>
          ) : null
        }
        summary={entry.summary}
        line={line}
        lineTone={tone}
        action={chip && <StateChip chip={chip} testID={`entry-pill:${entry.key}`} onPress={press} {...(cancel ? { onCancel: cancel } : {})} />}
      />
    </View>
  );
}

export function EntryGrid({ entries, sources }: { entries: readonly CatalogEntry[]; sources: readonly Source[] }) {
  const [width, setWidth] = useState(800);
  const count = columnsFor(width);
  return (
    <View
      testID="entry-grid"
      focusGroup
      accessibilityRole="list"
      onLayout={(bounds) => setWidth(bounds.width)}
      style={{ display: "grid", gridTemplateColumns: Array.from({ length: count }, () => "1fr" as const), gap: SPACE.inset, flexShrink: 0 }}
    >
      {entries.map((entry) => (
        <EntryCard key={entry.key} entry={entry} sources={sources} />
      ))}
    </View>
  );
}

function ToolRow({ entry, sources }: { entry: CatalogEntry; sources: readonly Source[] }) {
  const actions = useActions();
  const { chip, press, cancel } = useEntryChip(entry);
  const { line, tone } = entryLine(chip, sources, entry);
  return (
    <ItemRow
      testID={`tool:${entry.name}`}
      openTestID={`tool-open:${entry.name}`}
      onOpen={() => actions.openEntry(entry.key)}
      icon={<ToolTile />}
      name={entry.name}
      summary={entry.summary}
      line={line}
      lineTone={tone}
      action={chip && <StateChip chip={chip} testID={`entry-pill:${entry.key}`} onPress={press} {...(cancel ? { onCancel: cancel } : {})} />}
    />
  );
}

/** Command-line tools, one row each, in one card. */
export function ToolRows({ entries, sources }: { entries: readonly CatalogEntry[]; sources: readonly Source[] }) {
  return (
    <Group testID="tool-rows">
      {entries.map((entry) => (
        <ToolRow key={entry.key} entry={entry} sources={sources} />
      ))}
    </Group>
  );
}
