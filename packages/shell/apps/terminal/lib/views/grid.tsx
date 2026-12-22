/**
 * The tab in front: its grid of rows (line.tsx), drawn on the terminal's
 * ground, and what sits over it. The margin on the left holds each
 * command's mark from the shell integration: red for a command that failed
 * (its Light tone by day, its Dark tone by night), and for any of them a
 * press selects its output. The cursor is rosewater (D854), the letter under
 * a block cursor in the ground's colour.
 * A thin bar on the right edge shows where the view is while it is scrolled
 * back; the grid's size shows for a moment while the window is resized; the
 * bell flashes the grid's edge in its ink. A tab whose engine went away
 * takes no typing and draws no cursor; the window's notice says so.
 *
 * It reads the screen from the store (store.ts), so a frame re-renders this
 * and the rows that changed, nothing else.
 */

import { OPACITY, pill, SPACE, useColors, useDark, WEIGHT } from "@dashios/ui";
import { type Bounds, type KeyDownInfo, type PointerInfo, Text, View } from "@mirinjs/metal";
import { useEffect, useMemo, useRef, useState } from "react";
import { contrast, type TerminalPalette } from "../palette.ts";
import { cellAt, cellText, type Screen, scrolledBack } from "../screen.ts";
import { type ScreenStore, useScreen } from "../store.ts";
import { SizeNote } from "./grid-notes.tsx";
import { type Cell, color, Line, type Look, lookFor } from "./line.tsx";

/**
 * The margin left of the grid, where the marks go, and the same on the
 * right, so text never meets the window's edge; the gap over the grid, and
 * the same under it. The cells' leftover (less than one) adds to the right
 * and the bottom.
 */
export const MARGIN = SPACE.inset;
export const GRID_TOP = SPACE.s;
/** The ground's room around the grid, both sides together: what fitting a grid to the window subtracts. */
export const GRID_INSET = { width: MARGIN * 2, height: GRID_TOP * 2 } as const;
/** A failed command's mark: 3 px wide, inset 2 px from its row's top and bottom. */
const MARK_WIDTH = 3;
const MARK_INSET = SPACE.xxs;
/** Two presses this close (ms) and this near (cells) count as a double click. */
const MULTI_CLICK_MS = 400;
/** How long the grid's size shows after the window stops resizing (ms). */
const SIZE_SHOWN_MS = 1000;
/** How long the bell lights the grid's edge (ms), and how wide. */
const BELL_MS = 150;
const BELL_EDGE = SPACE.xxs;
/** A bar or underline cursor's thickness. */
const CURSOR_LINE = SPACE.xxs;
/** The scrollback bar: its width, its least height, and its room from the edge. */
const SCROLL_BAR = { width: SPACE.xs, least: SPACE.page, inset: SPACE.xxs } as const;

export interface GridProps {
  store: ScreenStore;
  /** The tab in front. */
  id: number;
  cell: Cell;
  palette: TerminalPalette;
  /** Bumped when the bell rings in this tab: the edge flashes. */
  bells: number;
  /** The engine went away: no cursor (the window's notice says so; Return starts a new shell, view.tsx). */
  lost: boolean;
  onKeyDown(key: KeyDownInfo): void;
  /** The pointer on a cell: press (with the click count), drag, release. */
  onSelect(phase: Exclude<PointerInfo["phase"], "hover">, x: number, y: number, clicks: number): void;
  onWheel(dy: number): void;
  /** A press on the mark on view row `y`: select that command's output. */
  onMark(y: number): void;
  onContextMenu(x: number, y: number): void;
  onLayout(bounds: Bounds): void;
}

export function Grid({ store, id, cell, palette, bells, lost, onKeyDown, onSelect, onWheel, onMark, onContextMenu, onLayout }: GridProps) {
  const colors = useColors();
  const screen = useScreen(store, id);
  // Selected letters are white on the accent's deep tone by night (CO-9).
  const selectionInk = useDark() ? colors.onSelection : null;
  // One object while nothing it is made of changes, so the rows' memo holds.
  const look = useMemo(
    () => lookFor(palette, colors.textSelection, screen.ink, screen.ground, selectionInk),
    [palette, colors.textSelection, screen.ink, screen.ground, selectionInk],
  );
  const grid = useRef<Bounds | null>(null);
  const lastPress = useRef({ at: 0, x: -1, y: -1, clicks: 0 });
  const size = useShownSize(screen.cols, screen.rows);
  const flashing = useFlash(bells);

  const onPointer = (event: PointerInfo): void => {
    // No `pointerHover` here: a hover never comes, but the type has it.
    if (event.phase === "hover") return;
    const bounds = event.bounds ?? grid.current;
    if (!bounds) return;
    const at = cellAt(event.x - bounds.x, event.y - bounds.y, cell.width, cell.height, screen.cols, screen.rows);
    let clicks = 1;
    if (event.phase === "down") {
      const last = lastPress.current;
      const now = Date.now();
      clicks = now - last.at < MULTI_CLICK_MS && Math.abs(last.x - at.x) <= 1 && last.y === at.y ? Math.min(last.clicks + 1, 3) : 1;
      lastPress.current = { at: now, x: at.x, y: at.y, clicks };
    }
    onSelect(event.phase, at.x, at.y, clicks);
  };

  return (
    <View
      testID="terminal-ground"
      style={{
        flex: 1,
        backgroundColor: look.ground,
        paddingLeft: MARGIN,
        paddingRight: MARGIN,
        paddingTop: GRID_TOP,
        paddingBottom: GRID_TOP,
        position: "relative",
      }}
      onContextMenu={(event) => onContextMenu(event.x, event.y)}
    >
      <Marks screen={screen} cell={cell} failed={colors.error} hover={colors.separator} onMark={onMark} />
      <View
        testID="terminal-grid"
        style={{ flex: 1, position: "relative", overflow: "hidden" }}
        onLayout={(bounds) => {
          grid.current = bounds;
          onLayout(bounds);
        }}
        onKeyDown={onKeyDown}
        onWheel={(wheel) => onWheel(wheel.dy)}
        onPointer={onPointer}
      >
        {screen.lines.map((spans, y) => (
          <Line key={y} spans={spans} look={look} cell={cell} />
        ))}
        {/* A lost shell takes no typing: no cursor invites it. */}
        {!lost && <TerminalCursor screen={screen} cell={cell} look={look} />}
      </View>
      {scrolledBack(screen.scroll) && <ScrollBar scroll={screen.scroll} track={screen.rows * cell.height} color={colors.textMuted} />}
      {size !== null && <SizeNote size={size} />}
      {flashing && (
        <View testID="terminal-bell" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderWidth: BELL_EDGE, borderColor: look.ink }} />
      )}
    </View>
  );
}

/**
 * The marks in the margin: a failed command's in ume; any of them, pressed,
 * selects its command's output. Each is a hit area the margin's width and a
 * row tall, washed under the pointer edge to edge: not a drawn button.
 */
function Marks({ screen, cell, failed, hover, onMark }: { screen: Screen; cell: Cell; failed: string; hover: string; onMark(y: number): void }) {
  return (
    <>
      {screen.marks.map((mark) => (
        <View
          key={mark.y}
          testID={`terminal-mark-${mark.y}`}
          accessibilityRole="button"
          accessibilityLabel={mark.failed ? "Select a failed command’s output" : "Select a command’s output"}
          onPress={() => onMark(mark.y)}
          style={{
            position: "absolute",
            left: 0,
            top: GRID_TOP + mark.y * cell.height,
            width: MARGIN,
            height: cell.height,
            alignItems: "center",
            justifyContent: "center",
            hoverBackgroundColor: hover,
          }}
        >
          {mark.failed && <View style={{ width: MARK_WIDTH, height: cell.height - MARK_INSET * 2, borderRadius: pill(MARK_WIDTH), backgroundColor: failed }} />}
        </View>
      ))}
    </>
  );
}

/**
 * The cursor on its cell, rosewater (D854): a bar, an underline or a hollow box in its tone; a block in its fill
 * under the letter in white (D875), or under a program's own colours the inverse block, its letter the ground or
 * the ink, whichever reads better, so it is never hidden.
 */
function TerminalCursor({ screen, cell, look }: { screen: Screen; cell: Cell; look: Look }) {
  const { cursor } = screen;
  if (!cursor.visible) return null;
  const under = cursor.style === "block" ? cellText(screen.lines[cursor.y] ?? [], cursor.x) : null;
  const wide = under !== null && under.span.w === 2 && Array.from(under.span.s).length === 1;
  const behind = under ? color(under.span.bg === undefined ? "bg" : under.span.bg, look, look.ground) : look.ground;
  const block = cursor.style === "block";
  const fill = block ? look.block.fill : look.cursor;
  const letter = look.block.letter ?? (contrast(behind, fill) >= contrast(look.ink, fill) ? behind : look.ink);
  const width = cursor.style === "bar" ? CURSOR_LINE : cell.width * (wide ? 2 : 1);
  return (
    <View
      testID="terminal-cursor"
      style={{
        position: "absolute",
        left: (wide && under ? under.span.x : cursor.x) * cell.width,
        top: cursor.y * cell.height + (cursor.style === "underline" ? cell.height - CURSOR_LINE : 0),
        width,
        height: cursor.style === "underline" ? CURSOR_LINE : cell.height,
        alignItems: "center",
        overflow: "hidden",
        ...(cursor.style === "hollow" ? { borderWidth: SPACE.px, borderColor: look.cursor } : { backgroundColor: fill }),
      }}
    >
      {under && (
        <View style={{ flexShrink: 0, width: width + cell.width * 2, alignItems: "center" }}>
          <Text
            style={{
              fontFamily: "monospace",
              fontSize: cell.fontSize,
              lineHeight: cell.height,
              color: letter,
              fontWeight: under.span.b ? WEIGHT.bold : WEIGHT.regular,
              fontStyle: under.span.i ? "italic" : "normal",
            }}
          >
            {under.text}
          </Text>
        </View>
      )}
    </View>
  );
}

/** Where the view is in the scrollback (`track` px tall): a thin bar at the right edge, only while scrolled back. */
function ScrollBar({ scroll, track, color: ink }: { scroll: readonly [number, number, number]; track: number; color: string }) {
  const [total, offset, len] = scroll;
  if (total <= 0 || track <= 0) return null;
  const height = Math.max((len / total) * track, SCROLL_BAR.least);
  const top = Math.min((offset / total) * track, track - height);
  return (
    <View
      testID="terminal-scrollbar"
      style={{
        position: "absolute",
        right: SCROLL_BAR.inset,
        top: GRID_TOP + top,
        width: SCROLL_BAR.width,
        height,
        borderRadius: pill(SCROLL_BAR.width),
        backgroundColor: ink,
        opacity: OPACITY.half,
      }}
    />
  );
}

/** The grid's size ("96×26") for a moment after it changes, not when it first appears. */
function useShownSize(cols: number, rows: number): string | null {
  const [shown, setShown] = useState<string | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (cols === 0) return;
    if (first.current) {
      first.current = false;
      return;
    }
    setShown(`${cols}×${rows}`);
    const timer = setTimeout(() => setShown(null), SIZE_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [cols, rows]);
  return shown;
}

/** True for a moment after `bells` changes. */
function useFlash(bells: number): boolean {
  const [on, setOn] = useState(false);
  const first = useRef(bells);
  useEffect(() => {
    if (bells === first.current) return;
    setOn(true);
    const timer = setTimeout(() => setOn(false), BELL_MS);
    return () => clearTimeout(timer);
  }, [bells]);
  return on;
}
