/**
 * The menu bar's status side: the items right of the app's menus, in one
 * row that never wraps or grows (VS: one chrome row). Each item is measured
 * as it draws, and so is each narrower form of one that has them (a "Your
 * turn" chip, D1221); when they don't all fit in the room the menus leave
 * (`fitStatus`, menubar-fit.ts), those forms are worn first, then those
 * whose turn it is go into "…", whose popover (bar-overflow.tsx) shows them
 * in a row. "…" is there only while something went, with a dot when one of
 * those wants attention.
 */

import { CLEAR, RADIUS, useColors } from "@dashios/ui";
import { type Bounds, View } from "@mirinjs/metal";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type BarStop, MORE_STOP, type StopKind } from "../../menus/index.ts";
import { barWashes } from "../../shared/glass/index.ts";
import { type Fit, fitStatus, MORE_WIDTH, STATUS_GAP, statusRow, UNMEASURED } from "./menubar-fit.ts";
import { BarRing, MORE_LABEL, More } from "./menubar-items.tsx";

export interface StatusSlot {
  key: string;
  /** Its turn to go into "…", lowest first; null: it never goes. */
  goes: number | null;
  /** Drawn inside the status area's one pill (battery to Control Center), which is pressed while Control Center is open. */
  inArea?: boolean;
  /** An app's or applet's item: "…" stands right of these. */
  extra?: boolean;
  /** It wants attention: "…" gets a dot while it is hidden. */
  attention?: boolean;
  /** What a screen reader says for it, and as the keyboard's ring reaches it (menus/bar-keys.ts). */
  label?: string;
  /** Opening it from the keyboard, as a click does, with where it is drawn; a slot without it is passed over. */
  open?: { kind: StopKind; run(bounds: Bounds | null): void };
  /** Its pill's corner radius, for the ring (5 when not said). */
  radius?: number;
  node: ReactNode;
  /** Narrower forms of it, widest first, worn before anything goes into "…" for want of room (D1221). */
  forms?: readonly ReactNode[];
  /** What its forms' widths follow beyond its key (a turn's words): when it changes, they are measured anew. */
  content?: string;
}

/** The key a form's width is kept under: the item's own for its widest, else the item's and the form's. */
const formKey = (key: string, form: number): string => (form === 0 ? key : `${key}\u0000${form}`);

export interface StatusSideProps {
  slots: readonly StatusSlot[];
  /** The room the menus leave (menubar-fit.ts `statusRoom`); null until the bar is measured, when everything shows. */
  room: number | null;
  /** The status area's pill is pressed (Control Center is open). */
  areaOpen: boolean;
  moreOpen: boolean;
  /** "…" was clicked: its right edge, and the hidden items' keys in the bar's order. */
  onMore: (right: number, hidden: readonly string[]) => void;
  /** What is hidden now, whenever it changes (an open "…" follows it). */
  onHidden?: (hidden: readonly string[]) => void;
  /** The item the keyboard's ring is on (a slot's key, or "more"); null for none. */
  focused?: string | null;
  /** The row's stops for the keyboard, left to right, after each draw (menus/bar-keys.ts). */
  onStops?: (stops: BarStop[]) => void;
  /** The Metal host takes accessibility props: "…" is named. */
  accessible?: boolean;
  /** The row's width as drawn (the voice chip sits clear of it). */
  onWidth?: (width: number) => void;
  /** The width every item would take, the hidden ones too (the jobs take what the others leave: menubar-program-slots.tsx). */
  onFull?: (width: number) => void;
}

/** Each item's width and place as drawn, and what fits: the forms worn, the items that go into "…" while the room is short. */
function useStatusFit(slots: readonly StatusSlot[], room: number | null, onHidden: StatusSideProps["onHidden"], onFull: StatusSideProps["onFull"]) {
  // Each item's width as last drawn, each form's apart: a hidden one keeps the width it had, so it comes back when
  // that much room does, and a form not worn now keeps its own, so the widest that fits is worn.
  const widths = useRef(new Map<string, number>());
  const contents = useRef(new Map<string, string>());
  // Where each item is drawn, for opening one from the keyboard.
  const placed = useRef(new Map<string, Bounds>());
  const [, remeasured] = useState(0);
  const measure = (key: string, form: number, bounds: Bounds) => {
    placed.current.set(key, bounds);
    const width = bounds.width;
    const was = widths.current.get(formKey(key, form));
    if (was !== undefined && Math.abs(was - width) < 0.5) return;
    widths.current.set(formKey(key, form), width);
    remeasured((n) => n + 1);
  };
  forgetChanged(slots, widths.current, contents.current);
  // The row's gap counts with each top-level item; the area's items touch.
  const items = slots.map((slot) => {
    const gap = slot.inArea ? 0 : STATUS_GAP;
    const width = (form: number) => (widths.current.get(formKey(slot.key, form)) ?? UNMEASURED) + gap;
    return { key: slot.key, goes: slot.goes, width: width(0), ...(slot.forms ? { narrower: slot.forms.map((_, index) => width(index + 1)) } : {}) };
  });
  const fit: Fit = room === null ? { shown: slots.map((slot) => slot.key), hidden: [] } : fitStatus(items, room, 0, MORE_WIDTH + STATUS_GAP);
  const hiddenKey = fit.hidden.join("\n");
  useEffect(() => {
    onHidden?.(hiddenKey === "" ? [] : hiddenKey.split("\n"));
  }, [hiddenKey, onHidden]);
  const full = items.reduce((sum, item) => sum + item.width, 0);
  useEffect(() => {
    onFull?.(full);
  }, [full, onFull]);
  return { fit, placed, measure };
}

/** A slot whose words changed (`content`) has its forms measured anew: the widths it had were for other words. */
function forgetChanged(slots: readonly StatusSlot[], widths: Map<string, number>, contents: Map<string, string>): void {
  for (const slot of slots) {
    if (slot.content === undefined || contents.get(slot.key) === slot.content) continue;
    if (contents.has(slot.key)) for (let form = 0; form <= (slot.forms?.length ?? 0); form++) widths.delete(formKey(slot.key, form));
    contents.set(slot.key, slot.content);
  }
}

/** The keyboard's stops, in the row's order: items that open or act, and "…". */
function statusStops(
  order: readonly string[],
  slots: readonly StatusSlot[],
  placed: Map<string, Bounds>,
  hidden: readonly string[],
  onMore: StatusSideProps["onMore"],
): BarStop[] {
  return order.flatMap((key): BarStop[] => {
    if (key === MORE_STOP) {
      const run = () => {
        const box = placed.get(MORE_STOP);
        onMore(box ? box.x + box.width : 0, hidden);
      };
      return [{ key, label: MORE_LABEL, kind: "panel", open: run }];
    }
    const slot = slots.find((each) => each.key === key);
    if (!slot?.open) return [];
    const { kind, run } = slot.open;
    return [{ key, label: slot.label ?? key, kind, open: () => run(placed.get(key) ?? null) }];
  });
}

/** The items in a row, "…" at `moreAt`; the ones marked `inArea` share one pill, pressed while Control Center is open. */
function arrangeStatus(
  visible: readonly StatusSlot[],
  moreAt: number,
  wrap: (slot: StatusSlot) => ReactNode,
  more: ReactNode,
  areaOpen: boolean,
  areaFill: string,
): ReactNode[] {
  const drawn: ReactNode[] = [];
  let area: ReactNode[] | null = null;
  const flushArea = () => {
    if (!area) return;
    drawn.push(
      <View
        key="status-area"
        testID="status-area"
        style={{
          flexShrink: 0,
          flexDirection: "row",
          alignItems: "center",
          height: 22,
          borderRadius: RADIUS.row,
          backgroundColor: areaOpen ? areaFill : CLEAR,
        }}
      >
        {area}
      </View>,
    );
    area = null;
  };
  visible.forEach((slot, index) => {
    if (index === moreAt) {
      flushArea();
      drawn.push(more);
    }
    if (slot.inArea) {
      area ??= [];
      area.push(wrap(slot));
      return;
    }
    flushArea();
    drawn.push(wrap(slot));
  });
  if (moreAt >= visible.length) {
    flushArea();
    drawn.push(more);
  }
  flushArea();
  return drawn;
}

export function StatusSide({
  slots,
  room,
  areaOpen,
  moreOpen,
  onMore,
  onHidden,
  focused = null,
  onStops,
  accessible = false,
  onWidth,
  onFull,
}: StatusSideProps) {
  const colors = useColors();
  const { fit, placed, measure } = useStatusFit(slots, room, onHidden, onFull);
  const shown = new Set(fit.shown);
  const attention = slots.some((slot) => slot.attention && !shown.has(slot.key));
  const wrap = (slot: StatusSlot) => {
    // The form the room leaves it (D1221): 0 its widest, as drawn by `node`.
    const form = fit.forms?.[slot.key] ?? 0;
    return (
      <View
        key={slot.key}
        testID={`status-slot:${slot.key}`}
        style={{ flexShrink: 0, position: "relative" }}
        onLayout={(bounds) => measure(slot.key, form, bounds)}
      >
        {form === 0 ? slot.node : (slot.forms?.[form - 1] ?? slot.node)}
        {focused === slot.key && <BarRing radius={slot.radius ?? 5} />}
      </View>
    );
  };
  // "…" stands right of the extras still shown, where the ones that went were: the newest are leftmost.
  const row = statusRow(slots, fit.hidden, MORE_STOP);
  const stops = statusStops(row.order, slots, placed.current, fit.hidden, onMore);
  useEffect(() => onStops?.(stops));
  const more = (
    <More
      key="status-more"
      open={moreOpen}
      attention={attention}
      focused={focused === MORE_STOP}
      onPress={(right) => onMore(right, fit.hidden)}
      onBounds={(bounds) => placed.current.set(MORE_STOP, bounds)}
      accessible={accessible}
    />
  );
  const drawn = arrangeStatus(
    slots.filter((slot) => shown.has(slot.key)),
    row.moreAt,
    wrap,
    more,
    areaOpen,
    barWashes(colors.text).open,
  );
  return (
    <View
      testID="status-side"
      onLayout={(bounds) => onWidth?.(bounds.width)}
      style={{
        marginLeft: "auto",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-end",
        gap: STATUS_GAP,
        flexShrink: 1,
        minWidth: 0,
        overflow: "hidden",
      }}
    >
      {drawn}
    </View>
  );
}
