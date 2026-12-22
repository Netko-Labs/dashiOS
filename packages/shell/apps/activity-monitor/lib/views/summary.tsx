/**
 * The strip under the table (View › Show Summary hides it): figures for the
 * open tab on either side of a graph of the last minutes (CPU load, memory
 * used, energy impact, disk and network activity), each graph's scale at its
 * top. The labels share one edge (a swatch's slot is kept on every row of a
 * column that has one) and the values another. The graph's place is pinned,
 * the same on every tab, and it narrows before a figure is cut. In a short
 * window the strip is one line of the tab's main figures and no graph.
 * Processes and threads are counted as the View menu shows them: kernel
 * threads only when they are shown. On Energy it says in words which app is
 * using the most. Its rows, the graph's head and box, and the strip itself grow
 * with Text size (`at`), so a larger figure never outgrows its row.
 */

import { CLEAR, RADIUS, SPACE, toneOf, useColors, useDark, useSurface, useTextScale, WEIGHT } from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import { sparkline } from "../graph.ts";
import type { Line } from "../lines.ts";
import type { MonitorState, Tab } from "../monitor.ts";
import { briefFigures, content, type Figure, type GraphSpec } from "../summary-figures.ts";

export const SUMMARY_HEIGHT = 132;
/** The strip as one line of figures, in a window shorter than `SHORT_WINDOW`. */
export const SUMMARY_BRIEF_HEIGHT = 36;
export const SHORT_WINDOW = 480;
/** The graph's drawing: as wide as `graphWidth` leaves it, between `min` and `max`. */
const GRAPH = { max: 260, min: 120, height: 74 } as const;
/** Above the graph's box: its title row. */
const HEAD_ROW = 15;
/** The strip's sides, the room between its three parts, and the least a figure column keeps. */
const STRIP = { side: 20, gap: SPACE.xl, figures: 150 } as const;
/** One figure's row: 4 rows fill the graph's box. */
const FIGURE_ROW = 19;

/** A measure at Text size: `useTextScale().at`; the default is Default's. */
type At = (px: number) => number;
const DEFAULT_AT: At = (px) => px;

/** The title row above the graph's box and the gap under it, at Text size `at`. */
const graphHead = (at: At): number => at(HEAD_ROW) + SPACE.xs;

/** The graph's width in a strip `width` wide: what the two figure columns leave (wider with Text size), kept between GRAPH.min and GRAPH.max. */
export function graphWidth(width: number, at: At = DEFAULT_AT): number {
  const left = width - 2 * STRIP.side - 2 * STRIP.gap - 2 * at(STRIP.figures);
  return Math.max(GRAPH.min, Math.min(GRAPH.max, Math.floor(left)));
}

function Figures({ figures, testID }: { figures: readonly Figure[]; testID: string }) {
  const colors = useColors();
  const { type, at } = useTextScale();
  const dark = useDark();
  const swatches = figures.some((figure) => figure.color !== undefined);
  return (
    // Centred on the graph's box, whatever the tab: the labels in one column, the values in another.
    <View
      testID={testID}
      style={{ flex: 1, minWidth: 0, height: at(GRAPH.height) + 2, marginTop: graphHead(at), flexDirection: "row", alignItems: "center", gap: SPACE.m }}
    >
      <View style={{ flexShrink: 0, flexDirection: "column" }}>
        {figures.map((figure) => (
          <View key={figure.label} style={{ height: at(FIGURE_ROW), flexDirection: "row", alignItems: "center", gap: SPACE.s }}>
            {swatches && (
              <View
                style={{
                  width: 8,
                  height: 8,
                  flexShrink: 0,
                  borderRadius: RADIUS.thumb,
                  backgroundColor: figure.color ? toneOf(figure.color, dark).mark : CLEAR,
                }}
              />
            )}
            <View style={{ flexShrink: 0 }}>
              <Text numberOfLines={1} style={{ fontSize: type.secondary.size, color: colors.textMuted }}>
                {figure.label}
              </Text>
            </View>
          </View>
        ))}
      </View>
      <View style={{ flexShrink: 1, minWidth: 0, flexDirection: "column" }}>
        {figures.map((figure) => (
          <View key={figure.label} style={{ height: at(FIGURE_ROW), justifyContent: "center", minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: type.secondary.size, fontWeight: WEIGHT.semibold, color: colors.text }}>
              {figure.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** The short window's strip: a few figures on one line, each label before its value. */
function Brief({ figures }: { figures: readonly Figure[] }) {
  const colors = useColors();
  const { type } = useTextScale();
  return (
    <View testID="summary-brief" style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: SPACE.sheet }}>
      {figures.map((figure) => (
        <View key={figure.label} style={{ flexShrink: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: SPACE.s }}>
          <View style={{ flexShrink: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: type.secondary.size, color: colors.textMuted }}>
              {figure.label}
            </Text>
          </View>
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: type.secondary.size, fontWeight: WEIGHT.semibold, color: colors.text }}>
              {figure.value}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function Graph({ title, series, max, scale, width }: GraphSpec & { width: number }) {
  const colors = useColors();
  const { type, at } = useTextScale();
  const tall = at(GRAPH.height);
  const surface = useSurface();
  const dark = useDark();
  return (
    <View testID="summary-graph" style={{ width: width + 2, flexShrink: 0, flexDirection: "column", gap: SPACE.xs }}>
      <View style={{ height: at(HEAD_ROW), flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ fontSize: type.caption.size, fontWeight: WEIGHT.semibold, color: colors.textMuted }}>{title}</Text>
        <Text style={{ fontSize: type.caption.size, color: colors.textMuted }}>{scale}</Text>
      </View>
      <View
        style={{
          width: width + 2,
          height: tall + 2,
          position: "relative",
          borderWidth: 1,
          borderColor: colors.separator,
          borderRadius: RADIUS.check,
          backgroundColor: surface.field,
          overflow: "hidden",
        }}
      >
        {[0.25, 0.5, 0.75].map((share) => (
          <View key={share} style={{ position: "absolute", left: 0, right: 0, top: Math.round(tall * share), height: 1, backgroundColor: colors.separator }} />
        ))}
        {series.map((each, index) => (
          <View key={index} style={{ position: "absolute", left: 0, top: 0 }}>
            <Svg markup={sparkline(each.values, max, width, tall)} width={width} height={tall} color={toneOf(each.color, dark).mark} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** The strip's height at Text size `at`: one line in a window shorter than `SHORT_WINDOW`. */
export const summaryHeight = (windowHeight: number, at: At = DEFAULT_AT): number => at(windowHeight < SHORT_WINDOW ? SUMMARY_BRIEF_HEIGHT : SUMMARY_HEIGHT);

export function Summary({
  tab,
  state,
  totals,
  top,
  width,
  height,
}: {
  tab: Tab;
  state: MonitorState;
  totals: { processes: number; threads: number };
  top: Line | null;
  /** The window's size: the graph narrows with its width, and a short one gets the one-line strip. */
  width: number;
  height: number;
}) {
  const colors = useColors();
  const surface = useSurface();
  const { at } = useTextScale();
  const { left, right, graph } = content(tab, state, totals, top);
  const brief = height < SHORT_WINDOW;
  return (
    <View
      testID="summary"
      style={{
        height: summaryHeight(height, at),
        flexShrink: 0,
        flexDirection: "row",
        // Pinned from the top, not centred: the graph sits at one height on every tab.
        alignItems: brief ? "center" : "flex-start",
        paddingTop: brief ? 0 : (at(SUMMARY_HEIGHT) - graphHead(at) - at(GRAPH.height) - 2) / 2 - 1,
        gap: STRIP.gap,
        paddingHorizontal: STRIP.side,
        borderTopWidth: 1,
        borderColor: colors.separator,
        backgroundColor: surface.window,
      }}
    >
      {brief ? (
        <Brief figures={briefFigures(tab, [...left, ...right])} />
      ) : (
        <>
          <Figures figures={left} testID="summary-left" />
          <Graph {...graph} width={graphWidth(width, at)} />
          <Figures figures={right} testID="summary-right" />
        </>
      )}
    </View>
  );
}
