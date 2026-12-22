/**
 * A pressed event's popover, beside it: its title, when it is (and when that
 * is in its own zone, when that differs from this computer's), its calendar,
 * repeat, alert, and place, with Delete and Edit… for the full sheet. Return
 * opens the sheet, ⌫ deletes, Esc closes; pressing elsewhere closes it too.
 */

import { Button, MENU, pill, RADIUS, SHADOW, SPACE, TYPE, useColors, useDark, useSurface, WEIGHT } from "@dashios/ui";
import { type Bounds, Text, View } from "@mirinjs/metal";
import { useState } from "react";
import { type Calendar, fromHere, hereZone, isZone, type Occurrence, zoneCity } from "../../../../src/shared/calendar/index.ts";
import type { ClockPrefs } from "../../../../src/shared/time/index.ts";
import { markOf } from "../colors.ts";
import { alertLabel, repeatSummary, timeSpan, titleOf } from "../format.ts";

export const POPOVER_WIDTH = 270;
const GAP = SPACE.m;
/** Its height before it is drawn: the title, the time, the buttons and the gaps, and a line for each of the rest. */
const ESTIMATE = { base: 146, line: 17 } as const;
/** The calendar's dot before its name. */
const DOT = 9;

/** Where the popover goes: beside the event, on whichever side has room, kept inside `area`. */
export function popoverOrigin(event: Bounds, area: Bounds, height: number): { x: number; y: number } {
  const right = event.x + event.width + GAP;
  const x = right + POPOVER_WIDTH <= area.x + area.width ? right : Math.max(area.x + GAP, event.x - GAP - POPOVER_WIDTH);
  const y = Math.max(area.y + GAP, Math.min(event.y, area.y + area.height - height - GAP));
  return { x, y };
}

/** "9:00 – 9:30 AM in New York" when the event keeps another zone's clock; null when it is this computer's. */
export function zoneNote(occurrence: Pick<Occurrence, "event" | "start" | "end">, prefs: ClockPrefs, here: string = hereZone()): string | null {
  const { event } = occurrence;
  if (event.allDay || event.zone === null || event.zone === here || !isZone(event.zone)) return null;
  const start = fromHere(occurrence.start, event.zone, here);
  const end = fromHere(occurrence.end, event.zone, here);
  return `${timeSpan(event, start, end, prefs)} in ${zoneCity(event.zone)}`;
}

interface EventPopoverProps {
  occurrence: Occurrence;
  calendar: Calendar | undefined;
  anchor: Bounds;
  area: Bounds;
  prefs: ClockPrefs;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}

/** The popover's keys: Esc closes it, Return edits, Delete deletes. */
function PopoverKeys({ onEdit, onDelete, onClose }: Pick<EventPopoverProps, "onEdit" | "onDelete" | "onClose">) {
  return (
    <View
      testID="popover:keys"
      onWindowKeyDown={(key) => {
        if (key.ctrl || key.alt || key.meta) return;
        if (key.key === "escape") onClose();
        else if (key.key === "enter") onEdit();
        else if (key.key === "backspace" || key.key === "delete") onDelete();
      }}
      style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0 }}
    />
  );
}

export function EventPopover({ occurrence, calendar, anchor, area, prefs, onEdit, onDelete, onClose }: EventPopoverProps) {
  const colors = useColors();
  const surface = useSurface();
  const dark = useDark();
  const { event } = occurrence;
  const repeats = repeatSummary(event, prefs);
  const zone = zoneNote(occurrence, prefs);
  const lines = [zone, repeats, event.alert !== null ? `Alert: ${alertLabel(event.alert, event.allDay)}` : null, event.location || null].filter(
    (line): line is string => line !== null,
  );
  // Placed by its drawn height once it has one (an estimate first), so a short window never cuts its buttons.
  const [drawn, setDrawn] = useState<number | null>(null);
  const at = popoverOrigin(anchor, area, drawn ?? ESTIMATE.base + lines.length * ESTIMATE.line);
  const line = (text: string, key: string) => (
    <Text key={key} numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>
      {text}
    </Text>
  );
  return (
    <View
      testID="popover"
      onLayout={(bounds) => {
        if (Math.round(bounds.height) !== drawn) setDrawn(Math.round(bounds.height));
      }}
      occlude
      focusTrap
      accessibilityRole="dialog"
      style={{
        position: "absolute",
        left: at.x,
        top: at.y,
        width: POPOVER_WIDTH,
        flexDirection: "column",
        gap: SPACE.xs,
        padding: SPACE.button,
        borderRadius: RADIUS.sheet,
        backgroundColor: surface.card,
        borderWidth: MENU.edge,
        borderColor: colors.menuEdge,
        shadow: SHADOW.xl,
        focusRingColor: colors.focusRing,
      }}
    >
      <PopoverKeys onEdit={onEdit} onDelete={onDelete} onClose={onClose} />
      <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.bold, color: colors.text }}>
        {titleOf(event)}
      </Text>
      <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.text }}>
        {timeSpan(event, occurrence.start, occurrence.end, prefs)}
      </Text>
      {lines.map((each, index) => line(each, String(index)))}
      {calendar && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, marginTop: SPACE.xxs }}>
          <View style={{ width: DOT, height: DOT, borderRadius: pill(DOT), backgroundColor: markOf(calendar.color, dark) }} />
          <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>
            {calendar.name}
          </Text>
        </View>
      )}
      <View style={{ flexDirection: "row", gap: SPACE.m, marginTop: SPACE.m }}>
        <Button label="Delete" testID="popover:delete" danger onPress={onDelete} />
        <View style={{ flex: 1 }} />
        <Button label="Edit…" testID="popover:edit" primary onPress={onEdit} />
      </View>
    </View>
  );
}
