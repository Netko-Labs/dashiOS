/** The voice band's pieces (voice.tsx): the mark at its start, Dashi's words lit as said, the card over it, the chip. */

import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { CHECK, LOGO, MIC, QUESTION, SCENE } from "../../glyphs.ts";
import { darkColors, loginColors, ON_COLOUR, OPACITY, pill, useType, WEIGHT } from "../../theme/index.ts";
import type { TvVoiceCard, TvVoicePhase } from "../voice-types.ts";
import { VOICE } from "./measures.ts";
import { Shade } from "./shade.tsx";
import { useTv } from "./unit.tsx";
import { loudness, spokenWords } from "./voice-lines.ts";

const COLORS = loginColors("dark");
/** The agents' mauve (CO-3): Dashi listening, speaking or at work; white on it. */
const AGENT = darkColors.agent;

/** A round mark with a glyph on it: white on the agents' mauve while Dashi is in it, the ink on a button's fill when not. */
export function VoiceDisc({ glyph, mauve, size }: { glyph: string; mauve: boolean; size?: number }): ReactNode {
  const { tv } = useTv();
  const across = size ?? tv.voice.mark;
  return (
    <View
      style={{
        width: across,
        height: across,
        borderRadius: pill(across),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: mauve ? AGENT : COLORS.button,
      }}
    >
      <Svg markup={glyph} size={across / 2} color={mauve ? ON_COLOUR : COLORS.ink} />
    </View>
  );
}

/** The room's loudness, a halo of the mauve round the microphone that grows with it. */
function Listening({ level }: { level: number }): ReactNode {
  const { tv } = useTv();
  const halo = tv.voice.mark + 2 * tv.voice.loud * loudness(level);
  return (
    <View style={{ width: tv.voice.mark, height: tv.voice.mark, alignItems: "center", justifyContent: "center" }}>
      <View
        testID="tv-voice-loudness"
        style={{ position: "absolute", width: halo, height: halo, borderRadius: pill(halo), backgroundColor: AGENT, opacity: OPACITY.half }}
      />
      <VoiceDisc glyph={MIC} mauve />
    </View>
  );
}

/** Three dots, the first lit: working on it. */
function Working(): ReactNode {
  const { tv, space } = useTv();
  const dot = tv.voice.dot;
  return (
    <View style={{ width: tv.voice.mark, height: tv.voice.mark, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs }}>
      {[1, OPACITY.half, OPACITY.disabled].map((opacity) => (
        <View key={opacity} style={{ width: dot, height: dot, borderRadius: pill(dot), backgroundColor: COLORS.ink, opacity }} />
      ))}
    </View>
  );
}

/** The mark at the band's start: what Dashi is doing, at a glance. */
export function VoiceMark({ phase }: { phase: TvVoicePhase }): ReactNode {
  const { tv } = useTv();
  switch (phase.kind) {
    case "listening":
      return <Listening level={phase.level} />;
    case "working":
      return <Working />;
    case "done":
      return phase.picture ? phase.picture(tv.voice.mark) : <VoiceDisc glyph={CHECK} mauve={false} />;
    case "answer":
      return <VoiceDisc glyph={LOGO} mauve />;
    case "agent":
      return <VoiceDisc glyph={SCENE} mauve />;
    case "missed":
      return <VoiceDisc glyph={QUESTION} mauve={false} />;
  }
}

/** Dashi's answer as it says it: the words said in the ink, the rest still quiet. */
export function Spoken({ answer, said }: { answer: string; said: number }): ReactNode {
  const type = useType();
  const words = spokenWords(answer, said);
  const style = { fontSize: type.title.size, lineHeight: type.title.line, fontWeight: WEIGHT.semibold };
  return (
    <View
      testID="tv-voice-spoken"
      accessibilityLabel={answer}
      style={{ flexDirection: "row", flexWrap: "wrap", columnGap: type.title.size * VOICE.space, rowGap: 0 }}
    >
      {words.map(({ word, lit }, index) => (
        // A word is its place in the sentence: the same word twice is two.
        <Text key={index} style={{ ...style, color: lit ? COLORS.ink : COLORS.muted }}>
          {word}
        </Text>
      ))}
    </View>
  );
}

/** What an answer shows over the band: its title beside where it came from, then a time and what is then, a line each. */
export function VoiceCard({ card }: { card: TvVoiceCard }): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const line = { fontSize: type.heading.size, lineHeight: type.heading.line };
  return (
    <View
      testID="tv-voice-card"
      style={{ width: tv.voice.card, padding: space.sheet, borderRadius: tv.tile.radius, flexDirection: "column", gap: space.inset }}
    >
      <Shade radius={tv.tile.radius} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.inset }}>
        {card.picture ? card.picture(tv.tile.disc) : null}
        <Text style={{ fontSize: type.title.size, lineHeight: type.title.line, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>{card.title}</Text>
      </View>
      {card.rows.map((row) => (
        <View key={row.id} testID={`tv-voice-row-${row.id}`} style={{ flexDirection: "row", alignItems: "baseline", gap: space.inset }}>
          <View style={{ width: tv.voice.when }}>
            <Text numberOfLines={1} style={{ ...line, color: COLORS.muted }}>
              {row.when}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ ...line, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>
              {row.what}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** An agent still at work once the band has gone: a chip at the top of the screen, in the middle (the home's clock is at its right), its mark and what it is on. */
export function VoiceChip({ words }: { words: string }): ReactNode {
  const type = useType();
  const { tv, space, tall } = useTv();
  const height = tall(tv.voice.chip);
  return (
    <View style={{ position: "absolute", top: tv.safe.y, left: 0, right: 0, alignItems: "center" }}>
      <View
        testID="tv-voice-chip"
        style={{
          height,
          borderRadius: pill(height),
          paddingLeft: space.xs,
          paddingRight: space.inset,
          flexDirection: "row",
          alignItems: "center",
          gap: space.m,
        }}
      >
        <Shade radius={pill(height)} />
        <VoiceDisc glyph={SCENE} mauve size={height - 2 * space.xs} />
        <Text numberOfLines={1} style={{ fontSize: type.body.size, lineHeight: type.body.line, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>
          {words}
        </Text>
      </View>
    </View>
  );
}
