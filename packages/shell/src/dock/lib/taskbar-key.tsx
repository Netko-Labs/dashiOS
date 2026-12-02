/**
 * One app's key on the taskbar (design.html AN-2, AN-5; the Mochi set's `desk/src/bar.js` `appHTML`): a column the
 * bar's height, its plate round the glyph, Andon's lamps behind it, the glyph alone (lit while the app runs, at 55 %
 * when every window is minimized, a little smaller while pressed) and its marks: a dash per window, three at most, the
 * first long for the window in front or one that asks (pink). A file dragged over it lights it white and brings the
 * app's window forward after 600 ms (the motion table).
 */

import { ProgressBar, useColors, useDark } from "@dashi/ui";
import { type Bounds, type DropInfo, type PointerInfo, View } from "@mirinjs/metal";
import { useEffect, useRef, useState } from "react";
import { AppIcon } from "../../shared/apps/index.ts";
import { TASKBAR } from "../../theme.ts";
import type { Badge } from "../badges.ts";
import { keyMark } from "./andon.ts";
import { appColour, isLit, keyState } from "./app-colour.ts";
import { MINIMIZED } from "./icon.tsx";
import { KeyLamps } from "./lamp.tsx";
import { TaskbarCount } from "./taskbar-badge.tsx";
import { MAX_MARKS, type TaskbarKey } from "./taskbar-model.ts";

/** How long a file rests over a key before its window comes forward (the motion table: "the time it takes"). */
export const DRAG_FORWARD_MS = 600;
/** A pressed glyph sinks to this (AN-2's table; nothing moves under Reduce Motion: it is the lamp that says it). */
const PRESSED = 0.92;

export interface TaskbarKeyProps {
  taskbarKey: TaskbarKey;
  rise: { offset: number; opacity: number };
  starting: boolean;
  attention: boolean;
  /** How faint it is drawn while its app is dragged. */
  dim: number;
  /** What its app says on it (DK-3): a count on the glyph, a progress in the marks' place. */
  badge?: Badge | undefined;
  /** The pointer is in its hover pictures: it stays lit (AN-5). */
  held?: boolean;
  /** The pointer came onto it, or left it (its hover pictures, taskbar-hover.tsx). */
  onHover?: (inside: boolean) => void;
  onPress: () => void;
  /** A file has rested over it: its window comes forward. */
  onBringForward: () => void;
  onPointer: (event: PointerInfo) => void;
  /** Where the key was laid out (window pixels): a drag measures from it, and the minimize animation aims at it. */
  onLayout: (bounds: Bounds) => void;
  onMenu: (x: number) => void;
}

/** A file over the key: true from its arrival until it leaves or is let go, and its window brought forward once it rests. */
function useDragOver(onBringForward: () => void): [boolean, (event: DropInfo) => void] {
  const [over, setOver] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const onDrop = (event: DropInfo): void => {
    const arriving = event.phase === "enter" || event.phase === "over";
    setOver(arriving);
    if (arriving && !timer.current) timer.current = setTimeout(onBringForward, DRAG_FORWARD_MS);
    if (!arriving && timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };
  return [over, onDrop];
}

interface FootProps {
  name: string;
  /** How many marks: a dash per window, three at most. */
  count: number;
  mark: ReturnType<typeof keyMark>;
  top: number;
  /** What its app says is under way (0–1): it takes the marks' place, the kit's bar a mark tall, 28 wide. */
  progress: number | undefined;
}

/** What a key says at its foot (AN-2, DK-3): its marks, a dash per window, the first long in front, pink when one asks; or a progress. */
function KeyFoot({ name, count, mark, top, progress }: FootProps) {
  const colors = useColors();
  if (progress !== undefined)
    return (
      <View style={{ position: "absolute", left: (TASKBAR.pitch - TASKBAR.progress.width) / 2, top }}>
        <ProgressBar value={progress} width={TASKBAR.progress.width} size="mark" label={name} testID={`taskbar-${name}-progress`} />
      </View>
    );
  if (count === 0) return null;
  const testID = mark.pink ? `taskbar-${name}-attention` : undefined;
  return (
    <View testID={testID} style={{ position: "absolute", left: 0, right: 0, top, flexDirection: "row", justifyContent: "center", gap: TASKBAR.mark.apart }}>
      {Array.from({ length: count }, (_, at) => (
        <View
          key={at}
          style={{
            width: at === 0 ? mark.width : TASKBAR.mark.short,
            height: TASKBAR.mark.height,
            borderRadius: TASKBAR.mark.height / 2,
            backgroundColor: mark.pink ? colors.attentionMark : colors.dot,
            // A pink mark is whole (it holds 3:1 as it is); the text's marks are softened, the front one less.
            ...(mark.pink ? {} : { opacity: mark.strong ? TASKBAR.mark.strong : TASKBAR.mark.run }),
          }}
        />
      ))}
    </View>
  );
}

export function TaskbarKeyView(props: TaskbarKeyProps) {
  const { taskbarKey, rise, starting, attention, dim, badge, held = false, onPress, onBringForward, onPointer, onLayout, onMenu } = props;
  const mode = useDark() ? "dark" : "light";
  const [hover, setHover] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [drag, onDrop] = useDragOver(onBringForward);
  const { entry } = taskbarKey;
  const state = keyState(entry, { hover: hover || held, attention, pressed, drag });
  const running = entry.windows.length > 0 || starting;
  const mark = keyMark(state, "bar");
  const glyph = TASKBAR.glyph * (pressed ? PRESSED : 1);
  const plateTop = (TASKBAR.height - TASKBAR.plate) / 2;
  const glyphTop = plateTop + (TASKBAR.plate - TASKBAR.glyph) / 2 - TASKBAR.glyphLift;
  const marksTop = plateTop + TASKBAR.plate - TASKBAR.mark.inset;
  const marks = Math.min(MAX_MARKS, Math.max(running ? 1 : 0, entry.windows.length));
  return (
    <View
      testID={`taskbar-${entry.app.name}`}
      accessibilityRole="button"
      accessibilityLabel={entry.app.name}
      onPress={onPress}
      onPointer={(event) => {
        if (event.phase === "down") setPressed(true);
        if (event.phase === "up") setPressed(false);
        onPointer(event);
      }}
      onLayout={onLayout}
      onHoverChange={(inside) => {
        setHover(inside);
        // Past the key Metal reports no release: a press that leaves it is over.
        if (!inside) setPressed(false);
        props.onHover?.(inside);
      }}
      onContextMenu={(event) => onMenu(event.x)}
      onDrop={onDrop}
      style={{ width: TASKBAR.pitch, height: TASKBAR.height, position: "relative", opacity: dim }}
    >
      <View style={{ position: "absolute", left: (TASKBAR.pitch - TASKBAR.plate) / 2, top: plateTop, width: TASKBAR.plate, height: TASKBAR.plate }}>
        <KeyLamps state={state} place="bar" side={TASKBAR.plate} colour={appColour(entry.app.icon, mode, entry.app.id)} />
      </View>
      {/* The entrance moves the glyph, not the key's box: the minimize animation aims at the box. */}
      <View
        style={{
          position: "absolute",
          left: (TASKBAR.pitch - glyph) / 2,
          top: glyphTop + (TASKBAR.glyph - glyph) / 2 + rise.offset,
          opacity: rise.opacity * (state.minimized ? MINIMIZED : 1),
        }}
      >
        <AppIcon source={entry.app.icon} host="bare" lit={isLit(running, state)} style={{ width: glyph, height: glyph }} />
      </View>
      <KeyFoot name={entry.app.name} count={marks} mark={mark} top={marksTop} progress={badge?.progress} />
      {badge?.count ? (
        <TaskbarCount count={badge.count} right={(TASKBAR.pitch + TASKBAR.glyph) / 2} top={glyphTop + rise.offset} testID={`taskbar-${entry.app.name}-count`} />
      ) : null}
    </View>
  );
}
