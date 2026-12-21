/**
 * Editing the widgets (round five, frame 3): the header says the keyboard's
 * path; each widget shows a minus to take it away, a grab cue on hover (drag
 * the card to move it), and a handle at its right edge that steps its size;
 * sizes are words, and the chosen widget's tag says "Weather · sapphire · Small
 * → Wide". One bar at the bottom: Add · Done. The gallery opens beside the
 * column (gallery.tsx).
 */

import { Frosted, OPACITY, pill, RADIUS, SPACE, TYPE, useTextScale, WEIGHT } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { type ReactNode, useRef, useState } from "react";
import { textWidth } from "../shared/file-browser/tile-name.ts";
import { resizeTag, widgetInfo } from "./catalog.ts";
import { WidgetColumn } from "./column.tsx";
import { EditBar } from "./edit-bar.tsx";
import type { EditSession } from "./edit-session.tsx";
import { useWidgetEnv } from "./env.tsx";
import { Gallery, type GalleryProps } from "./gallery.tsx";
import { packColumn, sizeWord } from "./layout.ts";
import { cycleSize, dropIndex } from "./lib/edit-keys.ts";
import { EDIT_RING } from "./lib/edit-ring.ts";
import { oneRow } from "./lib/views/widget.tsx";
import type { Placed, Placement, WidgetInfo, WidgetSize } from "./types.ts";

export const EDIT_HINT = "Tab · ⌥ arrows move · ⌥⇧ arrows resize";

/** The chosen widget's tag: "Weather · sapphire · Small", or "Weather · sapphire · Small → Wide" right after a resize. */
export function tagOf(info: WidgetInfo | null, from: WidgetSize | null, size: WidgetSize): string {
  return tagChoices(info, from, size)[0] ?? "";
}

/**
 * The tag's measures. It sits across the card's bottom edge at every size,
 * so it never covers a line of the card (a one-row card's number, pass 52; a
 * Rundown Large's last line, pass 54): the card's own 14-point padding is
 * under its top half (D500).
 */
export const TAG = { left: 10, right: 10, padding: SPACE.m, height: 20, fontSize: TYPE.caption.size, below: -10 } as const;
/** Semibold runs a little wider than `textWidth`'s estimate. */
const SEMIBOLD = 1.1;
/** The header pill over the column while editing: 26 tall, on thin glass (frost-objects board 22). */
const EDIT_HEAD = { height: 26 } as const;

/** The tag's words, fullest first: with the ink, without it, then the size alone. */
function tagChoices(info: WidgetInfo | null, from: WidgetSize | null, size: WidgetSize): string[] {
  if (!info) return [];
  const sizes = from && from !== size ? `${sizeWord(from)} → ${sizeWord(size)}` : sizeWord(size);
  const full = from && from !== size ? resizeTag(info, from, size) : [info.name, ...(info.colour ? [info.colour] : []), sizes].join(" · ");
  return [...new Set([full, `${info.name} · ${sizes}`, sizes, sizeWord(size)])];
}

/** The fullest tag that fits a card `width` wide whole: never cut ("Weather · sapphire · Small →…", pass 54). */
export function fittedTag(info: WidgetInfo | null, from: WidgetSize | null, size: WidgetSize, width: number): string {
  const choices = tagChoices(info, from, size);
  const room = width - TAG.left - TAG.right - 2 * TAG.padding;
  return choices.find((words) => textWidth(words) * TAG.fontSize * SEMIBOLD <= room) ?? choices.at(-1) ?? "";
}

interface DecorationProps {
  placed: Placed;
  tag: string;
  resizable: boolean;
  chosen: boolean;
  onChoose: () => void;
  onRemove: () => void;
  onResize: () => void;
  onDrag: (phase: "down" | "move" | "up", y: number) => void;
}

/** The chosen widget's ring (CO-9, D588; frost-objects board 22): 2 of ink, 3 out, the card's corner plus that. Purple is the keyboard's (KB-2). */
const chosenRing = (row: boolean) =>
  ({
    left: -EDIT_RING.out,
    top: -EDIT_RING.out,
    right: -EDIT_RING.out,
    bottom: -EDIT_RING.out,
    borderRadius: EDIT_RING.radius(row),
    borderWidth: EDIT_RING.width,
  }) as const;

function Decoration({ placed, tag, resizable, chosen, onChoose, onRemove, onResize, onDrag }: DecorationProps) {
  const { colours } = useWidgetEnv();
  const [hover, setHover] = useState(false);
  const { width, height } = placed;
  return (
    <View
      style={{ position: "absolute", left: 0, top: 0, width, height }}
      onHoverChange={setHover}
      onPointer={(event) => event.phase !== "hover" && onDrag(event.phase, event.y)}
      onPress={onChoose}
    >
      {chosen ? (
        <View
          testID={`edit-ring:${placed.placement.id}`}
          style={{ position: "absolute", ...chosenRing(oneRow(placed.placement.size)), borderColor: colours.text.ink }}
        />
      ) : null}
      {hover || chosen ? (
        <View
          style={{ position: "absolute", top: 8, left: width / 2 - 14, width: 28, height: 4, borderRadius: RADIUS.thumb, backgroundColor: colours.text.faint }}
        />
      ) : null}
      <View
        testID={`remove:${placed.placement.id}`}
        onPress={onRemove}
        style={{
          position: "absolute",
          left: -7,
          top: -7,
          width: 20,
          height: 20,
          borderRadius: RADIUS.card,
          backgroundColor: colours.text.ink,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View style={{ width: 8, height: 1.6, borderRadius: RADIUS.thumb, backgroundColor: colours.paper }} />
      </View>
      {resizable ? (
        <View
          testID={`resize:${placed.placement.id}`}
          onPress={onResize}
          style={{ position: "absolute", right: -3, top: height / 2 - 15, width: 5, height: 30, borderRadius: RADIUS.thumb, backgroundColor: colours.text.ink }}
        />
      ) : null}
      {chosen && tag ? (
        <View
          style={{
            position: "absolute",
            left: TAG.left,
            bottom: TAG.below,
            height: TAG.height,
            paddingLeft: TAG.padding,
            paddingRight: TAG.padding,
            borderRadius: TAG.height / 2,
            backgroundColor: colours.text.ink,
            justifyContent: "center",
          }}
        >
          <Text numberOfLines={1} style={{ fontSize: TAG.fontSize, fontWeight: WEIGHT.semibold, color: colours.paper }}>
            {tag}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Dragging a widget by its card: it follows the pointer and lands where its middle is let go. */
function useDragToMove(placements: readonly Placement[], move: (id: string, to: number) => void) {
  const drag = useRef<{ id: string; startY: number; boxY: number } | null>(null);
  const [dragY, setDragY] = useState<number | null>(null);
  const onDrag = (placed: Placed, phase: "down" | "move" | "up", y: number) => {
    if (phase === "down") drag.current = { id: placed.placement.id, startY: y, boxY: placed.y };
    else if (phase === "move" && drag.current) setDragY(y);
    else if (phase === "up" && drag.current) {
      if (Math.abs(y - drag.current.startY) > 6) {
        const boxes = packColumn(placements).map((each) => ({ id: each.placement.id, y: each.y, height: each.height }));
        move(drag.current.id, dropIndex(boxes, drag.current.id, drag.current.boxY + y - drag.current.startY + placed.height / 2));
      }
      drag.current = null;
      setDragY(null);
    }
  };
  const offset = (id: string): number | null => (drag.current?.id === id && dragY !== null ? dragY - drag.current.startY : null);
  return { onDrag, offset };
}

/** The column while editing; `session` (edit-session.tsx) holds what is chosen and hears the keys. Add opens or closes the gallery. */
export function EditWidgets({ placements, session: edit, onDone }: { placements: readonly Placement[]; session: EditSession; onDone: () => void }) {
  const { type } = useTextScale();
  const { colours } = useWidgetEnv();
  const { onDrag, offset } = useDragToMove(placements, (id, to) => edit.move(id, to));
  const decorate = (placed: Placed, tile: ReactNode) => {
    const { placement } = placed;
    const moved = offset(placement.id);
    const info = widgetInfo(placement.kind, edit.infos);
    return (
      <View style={{ width: placed.width, height: placed.height, ...(moved === null ? {} : { top: moved, opacity: OPACITY.strong }) }}>
        {tile}
        <Decoration
          placed={placed}
          tag={fittedTag(info, edit.chosen === placement.id ? edit.from : null, placement.size, placed.width)}
          resizable={(info?.sizes.length ?? 0) > 1}
          chosen={edit.chosen === placement.id}
          onChoose={() => edit.choose(placement.id)}
          onRemove={() => edit.remove(placement.id)}
          onResize={() => edit.resize(placement, cycleSize(edit.sizesOf(placement), placement.size))}
          onDrag={(phase, y) => onDrag(placed, phase, y)}
        />
      </View>
    );
  };
  return (
    <View style={{ flexDirection: "column", gap: SPACE.gap }}>
      <Frosted
        level="thin"
        testID="edit-head"
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: SPACE.gap,
          height: EDIT_HEAD.height,
          paddingLeft: SPACE.inset,
          paddingRight: SPACE.inset,
          borderRadius: pill(EDIT_HEAD.height),
        }}
      >
        <Text numberOfLines={1} style={{ fontSize: type.widget.small.size, fontWeight: WEIGHT.semibold, color: colours.text.ink }}>
          EDIT WIDGETS
        </Text>
        <View style={{ marginLeft: "auto" }}>
          <Text numberOfLines={1} style={{ fontSize: type.panel.detail.size, color: colours.text.secondary }}>
            {EDIT_HINT}
          </Text>
        </View>
      </Frosted>
      <WidgetColumn placements={placements} testID="widget-column-edit" decorate={decorate} />
      <EditBar onAdd={edit.gallery.toggle} onDone={onDone} />
    </View>
  );
}

/** The gallery beside the column, for every widget there is; a press on a size adds it. */
export function GalleryPanel({ placements, session, fit }: { placements: readonly Placement[]; session: EditSession; fit?: GalleryProps["fit"] }) {
  const { hub } = useWidgetEnv();
  const store = hub?.store;
  const weather = placements.find((each) => each.kind === "weather");
  return (
    <Gallery
      infos={session.gallery.all}
      chosen={session.gallery.kind}
      onChoose={session.gallery.pick}
      sizeAt={session.gallery.sizeAt}
      onAdd={(info, size) => void store?.add(info.kind, size)}
      mayGoOnAir={{ on: weather?.mayGoOnAir === true, set: (on) => weather && store?.update(weather.id, { mayGoOnAir: on }) }}
      {...(fit ? { fit } : {})}
    />
  );
}
