/**
 * One launcher row and one section head, on Dashi's measures (docs/design.html
 * LA-1, TY-1, RA-2): rows 40 tall with 28 px icons, 10 in at both ends, a 9
 * radius inside the panel's 4 of padding and 14 corners (the Mochi frame), the
 * name at 13 SemiBold, what follows it at 12, the kind at 11, all times the
 * person's text size (measures.ts). One line each (VS-2), except a question
 * asked in place (an add-on's "Get …?", which says what it can reach): it
 * wraps, and the row grows to hold it. The selected row is the chosen row's
 * look (CO-9): a wash of the accent and a bar by day, its deep tone under white
 * by night, a tick before its end (decisions.md D1105); the row under the
 * pointer only a neutral wash, so the two never look alike and ↩ is never in
 * doubt (D1133). What follows a name starts on one column across the list,
 * when the list gives one.
 *
 * At the right end a row shows one thing: a setting's control (its switch,
 * which Space flips, or its value), else the key that does it (a menu
 * item's shortcut, a verb's key; the selected row's ↩; ❖1–❖9 for the first
 * nine), each on the kit's keycap, else its kind, but never "App": the icon
 * says that (D1133).
 */

import { CHEVRON_RIGHT, ChosenBar, ChosenTick, Keycap, type Palette, RADIUS, Shortcut, SPACE, Switch, useColors, WEIGHT } from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import { AppIcon } from "../../shared/apps/index.ts";
import type { Row, RowIcon, Tone } from "../row-model.ts";
import { type Measures, STANDARD, useMeasures } from "./measures.ts";

export const ROW_HEIGHT = STANDARD.row;
export const HEAD_HEIGHT = STANDARD.head;
/** Left of a row's name: its padding, icon, and the gap after it. */
export const nameIndent = (m: Measures): number => 10 + m.icon + 10;

/** Above and below a wrapped question, so its lines sit in the row as one line sits in a 40 one. */
const QUESTION_PAD = SPACE.m;

/** Beside a long name (an extension's item), its words after it take at most this much, so the name is read first. */
const DETAIL_BESIDE_LONG = 220;
/** An agent's dot on its row's icon (Now), 6 across. */
const DOT = 6;
/** The stop square at a running agent's right end, as the menu bar's pill draws it. */
const STOP = 9;

/** A tone's ink (an extension's tag or glyph); on the chosen row, the chosen row's words. */
export const toneInk = (colors: Palette, tone: Tone | undefined): string =>
  tone === "success"
    ? colors.success
    : tone === "error"
      ? colors.error
      : tone === "warning"
        ? colors.warning
        : tone === "accent"
          ? colors.accentInk
          : tone === "secondary" || tone === "tertiary"
            ? colors.textMuted
            : colors.text;

function Icon({ icon, m, agent }: { icon: RowIcon; m: Measures; agent?: Row["agent"] }) {
  const colors = useColors();
  if ("none" in icon) return null;
  if ("image" in icon) return <AppIcon source={icon.image} style={{ width: m.icon, height: m.icon }} />;
  // An emoji is its own picture: no tile behind it.
  if ("text" in icon)
    return (
      <View style={{ width: m.icon, height: m.icon, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontSize: m.emoji }}>{icon.text}</Text>
      </View>
    );
  // A pane's own glyph in ink on a neutral tile: never tinted (CO-2, CO-4). Only Ask's glyph is shiso (CO-3).
  return (
    <View
      style={{ width: m.icon, height: m.icon, borderRadius: m.icon * 0.24, alignItems: "center", justifyContent: "center", backgroundColor: colors.button }}
    >
      <Svg markup={icon.glyph} size={m.glyph} color={agent === "ask" ? colors.attentionMark : toneInk(colors, icon.tone)} />
      {agent === "dot" && (
        <View
          testID="launcher:agent-dot"
          style={{ position: "absolute", right: -1, bottom: -1, width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.agentInk }}
        />
      )}
    </View>
  );
}

function StopSquare({ id, onStop }: { id: string; onStop: () => void }) {
  const colors = useColors();
  return (
    <View
      testID={`launcher:stop:${id}`}
      accessibilityRole="button"
      accessibilityLabel="Stop"
      onPress={onStop}
      style={{ width: 20, height: 20, alignItems: "center", justifyContent: "center" }}
    >
      <View style={{ width: STOP, height: STOP, borderRadius: RADIUS.thumb, backgroundColor: colors.agentInk }} />
    </View>
  );
}

/** An extension's tags at a row's right end, each in its tone's ink (the selection's ink on the wash). */
function Tags({ tags, selected, m }: { tags: NonNullable<Row["tags"]>; selected: boolean; m: Measures }) {
  const colors = useColors();
  return (
    <>
      {tags.map((tag) => (
        <View
          key={tag.text}
          style={{
            flexShrink: 0,
            paddingLeft: SPACE.s,
            paddingRight: SPACE.s,
            height: Math.round(m.small * 1.6),
            borderRadius: RADIUS.row,
            justifyContent: "center",
            backgroundColor: colors.button,
          }}
        >
          <Text style={{ fontSize: m.small, color: selected ? colors.onSelection : toneInk(colors, tag.tone) }}>{tag.text}</Text>
        </View>
      ))}
    </>
  );
}

/** The right end: an extension's tags, then the one thing a row shows there; it never gives way. */
function RowEnd({ row, keys, quiet, selected, m }: { row: Row; keys: string | undefined; quiet: string; selected: boolean; m: Measures }) {
  return (
    <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", gap: SPACE.gap }}>
      {row.tags && <Tags tags={row.tags} selected={selected} m={m} />}
      <RightEnd row={row} keys={keys} quiet={quiet} selected={selected} m={m} />
    </View>
  );
}

export interface ResultRowProps {
  row: Row;
  selected: boolean;
  onPress: () => void;
  /** Right-click: the row's action list. */
  onContextMenu?: () => void;
  /** The key that picks this row from anywhere in the list (❖1–❖9), shown at its end (D1133). */
  keys?: string;
  /** Where what follows the name starts, so the list's details share one column; none: right after the name. */
  column?: number;
  /** The stop square of a row that has one (`row.stop`). */
  onStop?: () => void;
  /** Props for the accessibility tree (access.ts); none on a host without one. */
  access?: Record<string, unknown>;
}

/** A kind the row's icon already says, so it is never written at its end (D1133). */
const SAID_BY_ICON = new Set(["", "App"]);

/** What the right end shows (see the module comment). */
function RightEnd({ row, keys, quiet, selected, m }: { row: Row; keys: string | undefined; quiet: string; selected: boolean; m: Measures }) {
  const tone = selected ? "lit" : "quiet";
  if (row.control?.kind === "switch") return <Switch testID={`launcher:switch:${row.id}`} on={row.control.on} />;
  if (row.control?.kind === "value") return <Text style={{ fontSize: m.detail, color: quiet }}>{row.control.text}</Text>;
  if (row.shortcut) return <Keycap testID={`launcher:key:${row.id}`} keys={row.shortcut} tone={tone} size={m.small} />;
  if (selected) return <Keycap testID={`launcher:key:${row.id}`} keys="↩" tone="lit" size={m.small} />;
  if (keys !== undefined) return <Keycap testID={`launcher:key:${row.id}`} keys={keys} size={m.small} />;
  if (!SAID_BY_ICON.has(row.kind)) return <Text style={{ fontSize: m.small, color: quiet }}>{row.kind}</Text>;
  return null;
}

/** A row's name: one line, or a question's words wrapped. An extension's name may be long (a pull request's title): it gives way too, with its words after it. */
function Title({ row, ink, m, column }: { row: Row; ink: string; m: Measures; column: number | undefined }) {
  // The list's column for what follows the names: a shorter name keeps its room, a longer one pushes its words on.
  const room = column !== undefined && row.detail !== undefined && !row.long && !row.question ? { minWidth: column } : {};
  return (
    <View style={row.long || row.question ? { flexShrink: 1, minWidth: 0 } : { flexShrink: 0, ...room }}>
      <Text
        {...(row.question ? {} : { numberOfLines: 1 as const })}
        style={{
          fontSize: m.title,
          color: ink,
          ...(row.question ? { lineHeight: Math.round(m.title * 1.38) } : {}),
          // Every name SemiBold, as the Mochi frame sets them; an answer (a sum, an extension's result) Bold over them.
          fontWeight: row.strong ? WEIGHT.bold : WEIGHT.semibold,
        }}
      >
        {row.title}
      </Text>
    </View>
  );
}

export function ResultRow({ row, selected, onPress, onContextMenu, keys, column, onStop, access }: ResultRowProps) {
  const colors = useColors();
  const m = useMeasures();
  // On the chosen row every word is its words (CO-9: the text by day, white by night). A destructive row is red's ink at
  // rest and the chosen row's once chosen, as a menu's is (CO-7); Ask's words are the agents' mauve until it is chosen.
  const ink = selected ? colors.onSelection : row.danger ? colors.error : row.agent === "ask" ? colors.agentInk : colors.text;
  const quiet = selected ? colors.onSelection : colors.textMuted;
  return (
    <View
      testID={`launcher:row:${row.id}`}
      onPress={onPress}
      {...(onContextMenu ? { onContextMenu } : {})}
      {...(access ?? {})}
      style={{
        position: "relative",
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.gap,
        // A question wraps: the row grows with it (the list follows its rows' height), and its key stays at the right end.
        ...(row.question ? { minHeight: m.row, paddingTop: QUESTION_PAD, paddingBottom: QUESTION_PAD } : { height: m.row }),
        paddingLeft: SPACE.gap,
        paddingRight: SPACE.gap,
        borderRadius: RADIUS.panelRow,
        // The selection is the chosen row's fill; the row under the pointer only a neutral wash, so ↩ is never in doubt.
        ...(selected ? { backgroundColor: colors.selectionWash } : { hoverBackgroundColor: colors.button }),
      }}
    >
      {selected && <ChosenBar testID={`launcher:row:${row.id}:bar`} />}
      <Icon icon={row.icon} m={m} {...(row.agent ? { agent: row.agent } : {})} />
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: SPACE.m }}>
        <Title row={row} ink={ink} m={m} column={column} />
        {row.chord !== undefined && <Shortcut keys={row.chord} color={ink} size={m.detail} />}
        {row.badge !== undefined && (
          <View
            testID={`launcher:badge:${row.id}`}
            style={{
              flexShrink: 0,
              paddingLeft: SPACE.xs,
              paddingRight: SPACE.xs,
              height: Math.round(m.small * 1.45),
              borderRadius: RADIUS.check,
              justifyContent: "center",
              backgroundColor: colors.button,
            }}
          >
            <Text style={{ fontSize: m.small, color: ink }}>{row.badge}</Text>
          </View>
        )}
        {row.detail !== undefined && (
          <View style={{ flexShrink: 1, minWidth: 0, ...(row.long ? { maxWidth: DETAIL_BESIDE_LONG } : {}) }}>
            <Text numberOfLines={1} style={{ fontSize: m.detail, color: row.attention && !selected ? colors.attention : quiet }}>
              {row.detail}
            </Text>
          </View>
        )}
      </View>
      {selected && <ChosenTick testID={`launcher:row:${row.id}:tick`} />}
      <RowEnd row={row} keys={keys} quiet={quiet} selected={selected} m={m} />
      {row.stop && onStop && <StopSquare id={row.id} onStop={onStop} />}
      {row.more && <Svg markup={CHEVRON_RIGHT} size={m.detail} color={quiet} />}
    </View>
  );
}

/** Slots held for rows still coming: the panel keeps its height, and the rows fill in without moving anything. */
export function ReservedRows({ count }: { count: number }) {
  const m = useMeasures();
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={{ height: m.row }} />
      ))}
    </>
  );
}

export function SectionHead({ title, aside }: { title: string; aside?: string }) {
  const colors = useColors();
  const m = useMeasures();
  return (
    // Its words line up with the rows' icons, 10 in (the Mochi frame).
    <View style={{ height: m.head, flexDirection: "row", alignItems: "center", paddingLeft: SPACE.gap, paddingRight: SPACE.gap, gap: SPACE.m }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: m.small, fontWeight: WEIGHT.semibold, color: colors.textMuted }}>
          {title}
        </Text>
      </View>
      {aside !== undefined && <Text style={{ fontSize: m.small, color: colors.textMuted }}>{aside}</Text>}
    </View>
  );
}
