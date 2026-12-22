/**
 * A notification's one card (NO-1, design.html "Notifications"), in the
 * banner and in the area alike, as caffeine/guards.png draws it (D1006): its
 * app's symbolic glyph in the app's own colour on a quiet 34 disc (IC-7,
 * CO-17; another maker's app its picture), the title 13 Bold beside the time
 * 11 in the sub, the body 12.5 in the text, and its actions as the kit's small
 * Buttons (NO-2). Padding 12. Where it sits decides its ground: the banner
 * floats on regular glass, the area's notes are paper.
 */

import { GLASS, Picture, pill, RADIUS, SPACE, TYPE, toneOf, useColors, useControlColors, useDark, WEIGHT } from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import { type ReactNode, useMemo } from "react";
import { AppIcon } from "../../shared/apps/index.ts";
import { symbolicOf } from "../../shared/icons/index.ts";

export const NOTE_CARD = {
  radius: RADIUS.sheet,
  padding: SPACE.inset,
  /** The lead: the symbolic glyph's disc, or another maker's picture. */
  icon: 34,
  /** The symbolic glyph on its disc. */
  glyph: 18,
  gap: SPACE.gap,
  /** The title's row, and the body's line. */
  summaryLine: 18,
  bodyLine: TYPE.panel.body.line,
  /** Between the title and the body, and the body and the actions. */
  textGap: SPACE.xs,
  actionsGap: SPACE.m,
  /** A small Button's height. */
  actionRow: 24,
  /** The right-hand column: the time, or the centre's ✕ on hover. */
  side: 54,
  critical: 7,
} as const;

/** A notification's picture beside its words, as the board's Screenshot card draws it (D1576): 72 × 46, a small control's corner. */
export const NOTE_PICTURE = { width: 72, height: 46, radius: RADIUS.row, gap: SPACE.gap } as const;

/** The picture a notification sent, small, beside its words. */
export function NoteThumb({ source }: { source: string }) {
  const { well } = useControlColors();
  const { separator } = useColors();
  return (
    <View
      testID="note-picture"
      style={{
        width: NOTE_PICTURE.width,
        height: NOTE_PICTURE.height,
        borderRadius: NOTE_PICTURE.radius,
        overflow: "hidden",
        flexShrink: 0,
        backgroundColor: well,
      }}
    >
      <Picture source={source} resizeMode="cover" style={{ width: NOTE_PICTURE.width, height: NOTE_PICTURE.height, borderRadius: NOTE_PICTURE.radius }} />
      <View
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          right: 0,
          bottom: 0,
          borderRadius: NOTE_PICTURE.radius,
          borderWidth: GLASS.hairline.width,
          borderColor: separator,
        }}
      />
    </View>
  );
}

/**
 * A notification's lead (IC-7, CO-17; D1006): Dashi's app as its symbolic glyph in the app's own colour (by day its
 * Light tone walked to 3:1 on white, by night its Dark tone) on a quiet disc, the well a tile's knob is when off; a
 * `quiet` one (a thing that stopped: Keep Awake's guards) in the text; another maker's app as its own picture.
 */
export function NoteGlyph({ source, quiet = false }: { source: string; quiet?: boolean }) {
  const symbolic = useMemo(() => symbolicOf(source), [source]);
  const dark = useDark();
  const { text } = useColors();
  const { well } = useControlColors();
  if (!symbolic) return <AppIcon source={source} resizeMode="contain" style={{ width: NOTE_CARD.icon, height: NOTE_CARD.icon }} />;
  return (
    <View
      testID="note-glyph"
      style={{
        width: NOTE_CARD.icon,
        height: NOTE_CARD.icon,
        flexShrink: 0,
        borderRadius: pill(NOTE_CARD.icon),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: well,
      }}
    >
      <Svg markup={symbolic.svg} size={NOTE_CARD.glyph} color={quiet ? text : toneOf(symbolic.colour, dark).glyph} />
    </View>
  );
}

export interface NoteCardProps {
  testID: string;
  icon: string;
  /** The glyph drawn quiet (NotifyInput's `quiet`). */
  quiet?: boolean;
  title: string;
  body: string;
  critical: boolean;
  /** The time, or a ✕ (the centre, on hover). */
  aside: ReactNode;
  /** The kit's small Buttons, one per action beyond `default`. */
  actions?: ReactNode;
  /** The picture it sent (a path), beside the words. */
  picture?: string | null;
  /** Its reply field, under the words. */
  reply?: ReactNode;
  /** The body keeps this many lines' room whatever it holds (the banner's height is set before it paints). */
  bodyLines?: number;
  /** A press on the card's words: the default action. */
  onOpen?: () => void;
  openTestID?: string;
}

/** The card's words and icon; its ground is the caller's (banner or centre). */
export function NoteCard({ testID, icon, quiet = false, title, body, critical, aside, actions, picture, reply, bodyLines, onOpen, openTestID }: NoteCardProps) {
  const colors = useColors();
  const words = (
    <View style={{ flex: 1, flexDirection: "column", gap: NOTE_CARD.textGap, minWidth: 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, height: NOTE_CARD.summaryLine }}>
        {critical && <View style={{ width: NOTE_CARD.critical, height: NOTE_CARD.critical, borderRadius: RADIUS.check, backgroundColor: colors.error }} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.bold, color: colors.text }}>
            {title}
          </Text>
        </View>
      </View>
      {body !== "" && (
        <View style={bodyLines ? { height: bodyLines * NOTE_CARD.bodyLine, overflow: "hidden" } : {}}>
          <Text style={{ fontSize: TYPE.panel.body.size, lineHeight: NOTE_CARD.bodyLine, color: colors.text }}>{body}</Text>
        </View>
      )}
    </View>
  );
  return (
    <View testID={testID} style={{ flexDirection: "row", alignItems: "flex-start" }}>
      <View
        {...(openTestID ? { testID: openTestID } : {})}
        onPress={onOpen}
        style={{ flex: 1, flexDirection: "row", gap: NOTE_CARD.gap, padding: NOTE_CARD.padding, paddingRight: 0, minWidth: 0 }}
      >
        <NoteGlyph source={icon} quiet={quiet} />
        <View style={{ flex: 1, flexDirection: "column", gap: NOTE_CARD.textGap, minWidth: 0 }}>
          {picture ? (
            <View style={{ flexDirection: "row", gap: NOTE_PICTURE.gap, alignItems: "center" }}>
              <NoteThumb source={picture} />
              {words}
            </View>
          ) : (
            words
          )}
          {actions && <View style={{ flexDirection: "row", gap: SPACE.s, paddingTop: NOTE_CARD.actionsGap - NOTE_CARD.textGap }}>{actions}</View>}
          {reply && <View style={{ paddingTop: NOTE_CARD.actionsGap - NOTE_CARD.textGap }}>{reply}</View>}
        </View>
      </View>
      <View
        style={{
          width: NOTE_CARD.side,
          height: NOTE_CARD.summaryLine + NOTE_CARD.padding,
          paddingTop: NOTE_CARD.padding,
          paddingRight: NOTE_CARD.padding,
          alignItems: "flex-end",
        }}
      >
        {aside}
      </View>
    </View>
  );
}

/** The time in the card's corner: "now", "5m". */
export function NoteTime({ words, onPress }: { words: string; onPress?: () => void }) {
  const colors = useColors();
  return (
    <View onPress={onPress} style={{ height: NOTE_CARD.summaryLine, justifyContent: "center" }}>
      <Text style={{ fontSize: TYPE.caption.size, color: colors.textMuted }}>{words}</Text>
    </View>
  );
}
