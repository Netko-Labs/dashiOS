/** The pieces every widget is printed from (round five's chrome.js): labels, words, the one number, buttons, rules and blanks. */

import {
  BREATH,
  Button,
  type ButtonInks,
  CLEAR,
  GlyphButton,
  pill,
  RADIUS,
  SPACE,
  scaleType,
  useFigures,
  useTextScale,
  useTextSize,
  WEIGHT,
} from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { type GlyphName, glyph } from "../shared/inks/index.ts";
import { useHostAbilities } from "../shared/metal/index.ts";
import { numberFace, unitFace } from "./lib/numerals.ts";
import { REDACT_LOCK, useCard, useRedacted } from "./look.tsx";

/**
 * A line cut to `max` characters at a word, with an ellipsis: mirin's host
 * draws nothing for a one-line text squeezed by a flexible box, so the words
 * are cut here and a text is never wrapped in `flex: 1` (as the
 * notifications' cards do).
 */
export function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max - 1);
  const space = head.lastIndexOf(" ");
  return `${(space > max / 2 ? head.slice(0, space) : head).trimEnd()}…`;
}

/** A label: small capitals in the secondary ink ("LISBON"). Metal has no letter-spacing, so it is upper-cased only. */
export function Lab({ children, strong, max = 30 }: { children: string; strong?: boolean; max?: number }) {
  const { type } = useTextScale();
  const c = useCard();
  return (
    <Text style={{ fontSize: type.widget.small.size, fontWeight: WEIGHT.semibold, color: strong ? c.ink : c.secondary }}>
      {cut(children.toUpperCase(), max)}
    </Text>
  );
}

/** A small line in the sub colour (words are the text and sub, CO-11): one line, cut with an ellipsis at `max`. */
export function Meta({ children, max = 32 }: { children: string; max?: number }) {
  const { type } = useTextScale();
  const c = useCard();
  return (
    <Text numberOfLines={1} style={{ fontSize: type.panel.detail.size, color: c.secondary }}>
      {cut(children, max)}
    </Text>
  );
}

/** "needs you" in attention's pink (CO-11, CO-15): an agent in this card asks. */
export function NeedsYou() {
  const { type } = useTextScale();
  const c = useCard();
  return (
    <Text numberOfLines={1} style={{ fontSize: type.panel.detail.size, fontWeight: WEIGHT.semibold, color: c.attention }}>
      needs you
    </Text>
  );
}

/** A title line: 13, semibold, ink; one line with an ellipsis. */
export function Title({
  children,
  size = 13,
  weight = "semibold",
  max = 34,
}: {
  children: string;
  size?: number;
  weight?: "semibold" | "500" | "normal";
  max?: number;
}) {
  const c = useCard();
  // At the person's text size, as every widget's words are (TY-3, D1253).
  const fontSize = scaleType(size, useTextSize());
  return (
    <Text numberOfLines={1} style={{ fontSize, fontWeight: weight, color: c.ink }}>
      {cut(children, max)}
    </Text>
  );
}

/** Body words: 12.5 in the secondary ink. */
export function Words({ children, lines = 1, ink, max = 40 }: { children: string; lines?: number; ink?: boolean; max?: number }) {
  const { type } = useTextScale();
  const c = useCard();
  return (
    <Text
      {...(lines === 1 ? { numberOfLines: 1 as const } : {})}
      style={{ fontSize: type.widget.body.size, lineHeight: type.body.line, color: ink ? c.ink : c.secondary }}
    >
      {lines === 1 ? cut(children, max) : children}
    </Text>
  );
}

/** The unit beside the one number: max(14, 0.3 em) (#12). */
const NUM = { unitLeast: 14, unitScale: 0.3 } as const;

/**
 * The one number (role "value"): printed in ink, the text colour (CO-11,
 * D1106: the card's colour is on its glyph and its bars, not on the digits;
 * a reading that is low passes its own `ink`, CO-13), its unit beside it at
 * max(14, 0.3 em) in the same ink, weight 400 (#12). Inter Display,
 * its weight following the value (#14: `weight` 0–1 → 300 to 500) where the
 * host draws it, Regular or Medium on an older one (lib/numerals.ts).
 */
export function Num({
  value,
  unit,
  size,
  weight = 0,
  plain,
  ink,
}: {
  value: string;
  unit?: string;
  size: number;
  weight?: number;
  plain?: boolean;
  ink?: string;
}) {
  const c = useCard();
  const colour = ink ?? (plain ? c.ink : c.value);
  const abilities = useHostAbilities();
  // Figures of one width (TY-4, D1101): a number that ticks keeps its place.
  const figures = useFigures();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
      <Text style={{ fontSize: size, lineHeight: Math.round(size * 0.95), color: colour, ...numberFace(abilities, size, weight), ...figures }}>{value}</Text>
      {unit ? (
        <View style={{ marginLeft: SPACE.xxs, marginTop: Math.round(size * 0.06) }}>
          <Text style={{ fontSize: Math.max(NUM.unitLeast, size * NUM.unitScale), color: colour, ...unitFace(abilities) }}>{unit}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** A glyph in the text, the sub, or the card's colour (`mark`: its Light tone by day, its Dark tone by night), or a reading's own (`color`: a low charge's). */
export function Glyph({ name, size = 14, tone = "ink", color }: { name: GlyphName; size?: number; tone?: "ink" | "mark" | "secondary"; color?: string }) {
  const c = useCard();
  return <Svg markup={glyph(name)} size={size} color={color ?? c[tone]} />;
}

/** The header row: a label at the left, something at the right. */
export function Head({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "stretch", justifyContent: "space-between", height: 14, gap: SPACE.m }}>
      {left}
      {right ? <View style={{ marginLeft: "auto" }}>{right}</View> : null}
    </View>
  );
}

export const Grow = () => <View style={{ flex: 1 }} />;

export function Rule() {
  const c = useCard();
  return <View style={{ height: 1, backgroundColor: c.hairline }} />;
}

export function VRule({ margin = 12 }: { margin?: number }) {
  const c = useCard();
  return <View style={{ width: 1, alignSelf: "stretch", backgroundColor: c.hairline, marginLeft: margin, marginRight: margin }} />;
}

/** What a round button's glyph does, for screen readers when it has no words. */
const GLYPH_NAMES: Partial<Record<GlyphName, string>> = { plus: "Add a minute", prev: "Previous", next: "Next", play: "Play", pause: "Pause", x: "Close" };

/**
 * A widget's button: the kit's Button in the inks look, in the card's own
 * colours (on air or on glass too), the one that goes ahead the accent under
 * white (CO-11), 26 tall; or a round GlyphButton, 30 (60 wide when it leads,
 * filled).
 */
export function Btn({
  label,
  icon,
  fill,
  round,
  onPress,
  testID,
  grow,
}: {
  label?: string;
  icon?: GlyphName;
  fill?: boolean | "ink";
  round?: boolean;
  onPress?: () => void;
  testID?: string;
  grow?: boolean;
}) {
  const c = useCard();
  const inks: ButtonInks = { ink: c.ink, ground: CLEAR, edge: c.hairline, fill: fill === "ink" ? c.ink : c.fill, onFill: fill === "ink" ? c.paper : c.onFill };
  const press = onPress ?? (() => {});
  const name = label ?? (icon ? (GLYPH_NAMES[icon] ?? icon) : "");
  const id = testID ?? `widget-button:${name}`;
  if (round && icon) {
    return <GlyphButton testID={id} glyph={glyph(icon)} label={name} look="inks" inks={inks} {...(fill ? { filled: true, wide: true } : {})} onPress={press} />;
  }
  return (
    <View style={grow ? { flex: 1, flexDirection: "row" } : { flexDirection: "row" }}>
      <Button
        testID={id}
        label={name}
        look="inks"
        size="small"
        inks={inks}
        {...(fill ? { primary: true } : {})}
        {...(grow ? { fill: true } : {})}
        {...(icon ? { glyph: glyph(icon) } : {})}
        onPress={press}
      />
    </View>
  );
}

/** The shortest a blank that fills its row may get: still a line, never a dot. */
export const BLANK_LEAST = 12;
/** What a filling blank leaves at its right, so its line ends before the card's corner lock (card padding 14). */
export const BLANK_LOCK_ROOM = REDACT_LOCK.inset + REDACT_LOCK.size + 4 - 14;

/**
 * A private value on the lock screen: a form's blank, labelled with what it
 * hides (EVENT, NOTE). `width: "fill"` takes what is left of its row and no
 * more, for a row whose room depends on the number beside it (D500).
 */
export function Blank({ what, width }: { what?: string; width: number | "fill" }) {
  const { type } = useTextScale();
  const c = useCard();
  const fill = width === "fill";
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-end",
        gap: SPACE.s,
        height: 15,
        ...(fill ? { flex: 1, minWidth: 0, marginRight: BLANK_LOCK_ROOM } : {}),
      }}
    >
      {what ? <Text style={{ fontSize: type.widget.label.size, fontWeight: WEIGHT.semibold, color: c.secondary }}>{what.toUpperCase()}</Text> : null}
      <View style={{ height: 1, marginBottom: SPACE.xxs, backgroundColor: c.faint, ...(fill ? { flex: 1, minWidth: BLANK_LEAST } : { width }) }} />
    </View>
  );
}

/** Words that are the person's (an event, a note): a blank while the card is redacted. */
export function Private({ what, width, children }: { what: string; width: number | "fill"; children: ReactNode }) {
  return useRedacted() ? <Blank what={what} width={width} /> : children;
}

/** The "Now" tag: 18 tall, its dot 7 (CO-12). */
const NOW_TAG = { height: 18, dot: 7 } as const;

/** How the "Now" tag breathes, where the host can: the one heartbeat (BREATH, M3, D1193), still under Reduce Motion. */
export const NOW_BREATH = BREATH;

/**
 * The "Now" tag on the card on air (CO-12, frost-objects board 22, D844): a 7-point dot in the holder's own
 * colour (the card's mark: a timer sky, music pink, an agent mauve) beside "Now" in the text, as the bar's
 * capsule carries it; it breathes on a host that takes `pulse`.
 */
export function NowTag() {
  const { type } = useTextScale();
  const { pulse } = useHostAbilities();
  const c = useCard();
  return (
    <View
      testID="now-tag"
      {...(pulse ? { pulse: NOW_BREATH } : {})}
      style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, height: NOW_TAG.height }}
    >
      <View testID="now-dot" style={{ width: NOW_TAG.dot, height: NOW_TAG.dot, borderRadius: pill(NOW_TAG.dot), backgroundColor: c.mark }} />
      <Text style={{ fontSize: type.caption.size, fontWeight: WEIGHT.semibold, color: c.ink }}>Now</Text>
    </View>
  );
}

/** A live item on standby: a hollow ring in faint (it needn't be read). */
export function Standby() {
  const c = useCard();
  return <View testID="standby" style={{ width: 8, height: 8, borderRadius: RADIUS.check, borderWidth: 1.3, borderColor: c.faint }} />;
}
