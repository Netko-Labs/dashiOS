/**
 * The state on every row and page, apps and applets alike: Get (the ink primary button: it is the thing to do
 * here), Open (secondary), Update (primary), each as wide as the row's action column (`ROW.action`, D1584);
 * "Installed" or "Needs a newer Dashi" as plain words on a page, and on a row in its third line instead (the
 * column stays empty), since something that does nothing shouldn't look like a button; and while a change runs or
 * waits, its progress with a × that stops it (the queue can take back any change, from anywhere).
 */

import { Button, CLOSE, ProgressBar, SPACE, ToolbarButton, TYPE, useColors } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { ROW } from "./item-row.tsx";
import { type Chip, chipLabel } from "./model.ts";

/** Its widths: a row's (its action column), a page's (a little wider), and the × beside a bar. */
export const STATE_WIDTH = { row: ROW.action, page: 96, cancel: 24 } as const;

export interface StateChipProps {
  chip: Chip;
  /** Get, Open, or Update pressed. */
  onPress?: () => void;
  /** × pressed on a busy chip. */
  onCancel?: () => void;
  testID: string;
  /** A page's chip, a little wider than a row's. */
  wide?: boolean;
}

/** The words a row's third line says for a chip its action column leaves out ("Installed", "Needs a newer Dashi"); null for the others. */
export function chipLine(chip: Chip): string | null {
  return chip.kind === "installed" || chip.kind === "unavailable" ? chipLabel(chip) : null;
}

export function StateChip({ chip, onPress, onCancel, testID, wide }: StateChipProps) {
  const colors = useColors();
  const width = wide ? STATE_WIDTH.page : STATE_WIDTH.row;
  if (chip.kind === "busy") {
    const { operation } = chip;
    // In a row the bar and its × share the action column; a page gives the bar its own width.
    const bar = wide ? width : width - STATE_WIDTH.cancel - SPACE.xs;
    return (
      <View
        testID={`${testID}:busy`}
        style={{ width: wide ? width + STATE_WIDTH.cancel : width, flexShrink: 0, flexDirection: "column", alignItems: "flex-end", gap: SPACE.xs }}
      >
        <Text numberOfLines={1} style={{ fontSize: TYPE.caption.size, color: colors.textMuted }}>
          {chipLabel(chip)}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.xs }}>
          <ProgressBar value={operation.status === "running" ? (operation.progress?.fraction ?? null) : null} width={bar} />
          {onCancel && (
            <ToolbarButton testID={`${testID}:cancel`} glyph={CLOSE} tooltip={operation.status === "queued" ? "Take back" : "Stop"} onPress={onCancel} />
          )}
        </View>
      </View>
    );
  }
  if (chip.kind === "installed" || chip.kind === "unavailable") {
    // A row says it in its third line; a page says it where its button would be.
    if (!wide) return null;
    return (
      <View testID={`${testID}:${chip.kind}`} style={{ minWidth: width, flexShrink: 0, alignItems: "flex-end", justifyContent: "center" }}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.textMuted, textAlign: "right" }}>
          {chipLabel(chip)}
        </Text>
      </View>
    );
  }
  return (
    <View style={{ width, flexShrink: 0, flexDirection: "row" }}>
      <Button testID={testID} label={chipLabel(chip)} primary={chip.kind !== "open"} fill onPress={() => onPress?.()} />
    </View>
  );
}
