/** A table's pieces (table.tsx): what a column is, the header of titles that sort, and one row. */

import { type DragFiles, type DropInfo, type Modifiers, type PointerInfo, Svg, Text, View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { useFigures } from "./figures.tsx";
import { CHEVRON_DOWN, CHEVRON_UP } from "./glyphs.ts";
import { nextSort, type SortableColumn, type SortState } from "./table-sort.ts";
import { CLEAR, RADIUS, useColors, useSurface, useTextScale, WEIGHT } from "./theme/index.ts";

export interface Column<T> extends SortableColumn<T> {
  title: string;
  /** Pixels; columns without one share what is left. */
  width?: number;
  align?: "left" | "right";
  /** Draws the cell instead of its text (an icon beside the name); on a selected row its words are `onSelection` ink. */
  cell?: (row: T, selected: boolean) => ReactNode;
}

export const TABLE_PAD = 10;
/** The header's row at the default text size; it grows with the titles it holds (TY-3, D1253). */
export const TABLE_HEAD = 26;
/** Between a column's title and its sort arrow. */
const SORT_GAP = 3;

/** A cell's box: a column's width grows with the text size (`at`), so its values keep their room (TY-3, D1253). */
function cellBox(width: number | undefined, align: "left" | "right" | undefined, at: (px: number) => number) {
  return {
    ...(width !== undefined ? { width: at(width), flexShrink: 0 as const } : { flex: 1, minWidth: 0 }),
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: align === "right" ? ("flex-end" as const) : ("flex-start" as const),
    paddingHorizontal: TABLE_PAD / 2,
  };
}

/** The column titles: a click sorts by one, and the sorted one carries an arrow. */
export function TableHeader<T>({
  columns,
  sort,
  onSort,
  testID,
}: {
  columns: ReadonlyArray<Column<T>>;
  sort: SortState | null;
  onSort: (sort: SortState) => void;
  testID: string;
}) {
  const colors = useColors();
  // Text size reaches the titles and their row (TY-3, D1253).
  const { type, at } = useTextScale();
  return (
    <View
      style={{
        height: at(TABLE_HEAD),
        flexShrink: 0,
        flexDirection: "row",
        paddingHorizontal: TABLE_PAD / 2,
        borderBottomWidth: 1,
        borderColor: colors.separator,
      }}
    >
      {columns.map((column, index) => {
        const sorted = sort?.key === column.key;
        const arrow = sorted && <Svg markup={sort.ascending ? CHEVRON_UP : CHEVRON_DOWN} size={10} color={colors.textMuted} />;
        const ink = {
          fontSize: type.caption.size,
          fontWeight: sorted ? WEIGHT.bold : WEIGHT.semibold,
          color: sorted ? colors.text : colors.textMuted,
        } as const;
        return (
          <View
            key={column.key}
            testID={`${testID}:sort:${column.key}`}
            onPress={() => onSort(nextSort(sort, column))}
            style={{
              ...cellBox(column.width, column.align, at),
              gap: SORT_GAP,
              // The divider takes its 1 from the padding, so a title starts on its values' edge.
              borderLeftWidth: index > 0 ? 1 : 0,
              ...(index > 0 ? { paddingLeft: TABLE_PAD / 2 - 1 } : {}),
              borderColor: colors.separator,
              hoverBackgroundColor: colors.button,
            }}
          >
            {/* A right-aligned column's title ends on its figures' edge, its arrow before it; a one-line Text fills its cell, so this one is bare. */}
            {column.align === "right" && arrow}
            {column.align === "right" ? (
              <Text style={ink}>{column.title}</Text>
            ) : (
              <Text numberOfLines={1} style={ink}>
                {column.title}
              </Text>
            )}
            {column.align !== "right" && arrow}
          </View>
        );
      })}
    </View>
  );
}

export interface TableRowProps<T> {
  row: T;
  columns: ReadonlyArray<Column<T>>;
  testID: string;
  /** On the alternate ground. */
  striped: boolean;
  chosen: boolean;
  muted: boolean;
  height: number;
  onSelect: (held: Modifiers) => void;
  /** A steady table's row says when the pointer aims at it and when the button goes down or up on it. */
  steady?: { aim: () => void; press: (down: boolean) => void };
  dragFiles?: DragFiles;
  /** Files dropped on the row; it lights up while they are over it. */
  onDrop: ((event: DropInfo) => void) | null;
  onContextMenu?: (point: { x: number; y: number }) => void;
}

export function TableRow<T>({ row, columns, testID, striped, chosen, muted, height, onSelect, steady, dragFiles, onDrop, onContextMenu }: TableRowProps<T>) {
  const colors = useColors();
  const surface = useSurface();
  const [dropOver, setDropOver] = useState(false);
  const ink = chosen ? colors.onSelection : muted ? colors.textMuted : colors.text;
  // A table's numbers line up down their column (TY-4, D1101).
  const figures = useFigures();
  // Text size reaches the cells (TY-3, D1253); the row's height comes grown (table.tsx).
  const { type, at } = useTextScale();
  return (
    <View
      testID={testID}
      onPress={(event) => onSelect(event.modifiers)}
      {...(steady
        ? {
            onHoverChange: (hovered: boolean) => {
              if (hovered) steady.aim();
            },
            onPointer: (event: PointerInfo) => {
              if (event.phase !== "move") steady.press(event.phase === "down");
            },
          }
        : {})}
      {...(dragFiles ? { dragFiles } : {})}
      {...(onDrop
        ? {
            onDrop: (event: DropInfo) => {
              if (event.phase === "enter") setDropOver(true);
              else if (event.phase === "leave" || event.phase === "drop") setDropOver(false);
              onDrop(event);
            },
          }
        : {})}
      {...(onContextMenu ? { onContextMenu } : {})}
      style={{
        height,
        flexShrink: 0,
        flexDirection: "row",
        borderRadius: RADIUS.row,
        backgroundColor: chosen ? colors.selectionWash : striped ? surface.stripe : CLEAR,
        ...(dropOver ? { borderWidth: 2, borderColor: colors.selection } : {}),
      }}
    >
      {columns.map((column) => (
        <View key={column.key} style={cellBox(column.width, column.align, at)}>
          {column.cell ? (
            column.cell(row, chosen)
          ) : (
            <Text numberOfLines={1} style={{ fontSize: type.secondary.size, color: ink, textAlign: column.align ?? "left", ...figures }}>
              {column.text(row)}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}
