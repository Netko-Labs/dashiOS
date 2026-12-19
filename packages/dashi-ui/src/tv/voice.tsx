/**
 * Dashi's voice on a TV (docs/tv/design.md, "Voice"; decisions.md D1732; the microphone is docs/voice.md's "The remote").
 * While Siri is held, a band low on the screen over whatever is there, the home, an app or a film. It shows that Dashi
 * listens (the room's loudness round a microphone, the words as they come), then what came of it: something done, an
 * answer said aloud and lit word by word, an agent at work. An answer may stand a card over the band; an agent that
 * asks first stands its question there, worked with the ring. What is under it is dimmed a little, and stays in sight;
 * a film is not dimmed.
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { SCENE } from "../glyphs.ts";
import { Appearance, loginColors, OPACITY, pill, TRUE_BLACK, useType, WEIGHT } from "../theme/index.ts";
import { TvChoices } from "./lib/choices.tsx";
import { tvKeyOf } from "./lib/key-of.ts";
import { tvPoint } from "./lib/measures.ts";
import { Shade } from "./lib/shade.tsx";
import { TvPoints, useTv } from "./lib/unit.tsx";
import { bandLines } from "./lib/voice-lines.ts";
import { Spoken, VoiceCard, VoiceChip, VoiceDisc, VoiceMark } from "./lib/voice-parts.tsx";
import type { TvVoiceAsk, TvVoicePhase, TvVoiceProps } from "./voice-types.ts";

const COLORS = loginColors("dark");

export function TvVoice({ size, textSize, phase, card, ask, chip, dim = true, onKey }: TvVoiceProps): ReactNode {
  return (
    <Appearance dark>
      <TvPoints unit={tvPoint(size)} textSize={textSize}>
        <Stage dim={dim && (phase !== null || ask !== undefined)} onKey={onKey}>
          {chip === undefined ? null : <VoiceChip words={chip} />}
          {ask ? <Ask ask={ask} /> : null}
          {card ? <VoiceCard card={card} /> : null}
          {phase ? <Band phase={phase} /> : null}
        </Stage>
      </TvPoints>
    </Appearance>
  );
}

/**
 * The whole screen, what it holds stacked up from the foot of the safe area. While Dashi listens or asks, what is under
 * it is dimmed a little, so the band reads as the one thing on the screen; a chip alone leaves it as it is.
 */
function Stage({ dim, onKey, children }: { dim: boolean; onKey: TvVoiceProps["onKey"]; children: ReactNode }): ReactNode {
  const { tv, space } = useTv();
  return (
    <View
      testID="tv-voice"
      onWindowKeyDown={onKey ? (key) => onKey(tvKeyOf(key)) : undefined}
      style={{ flex: 1, flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: space.page, paddingBottom: tv.safe.y + space.xl }}
    >
      {dim ? (
        <View
          testID="tv-voice-dim"
          style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: TRUE_BLACK.ground, opacity: OPACITY.disabled }}
        />
      ) : null}
      {children}
    </View>
  );
}

/** The band: the mark, then a quiet line, the main one and another quiet one, as the phase has them. */
function Band({ phase }: { phase: TvVoicePhase }): ReactNode {
  const type = useType();
  const { tv, space, tall } = useTv();
  const height = tall(tv.voice.height);
  const lines = bandLines(phase);
  const quiet = { fontSize: type.body.size, lineHeight: type.body.line, color: COLORS.muted };
  return (
    <View
      testID={`tv-voice-band-${phase.kind}`}
      accessibilityRole="status"
      accessibilityLabel={lines.main}
      style={{
        width: tv.voice.band,
        minHeight: height,
        borderRadius: pill(height),
        paddingVertical: space.inset,
        paddingLeft: space.page,
        paddingRight: space.xl,
        flexDirection: "row",
        alignItems: "center",
        gap: space.inset,
      }}
    >
      <Shade radius={pill(height)} />
      <VoiceMark phase={phase} />
      <View style={{ flex: 1, flexDirection: "column", gap: space.xxs }}>
        {lines.above === undefined ? null : (
          <Text numberOfLines={1} style={quiet}>
            {lines.above}
          </Text>
        )}
        {phase.kind === "answer" ? (
          <Spoken answer={phase.answer} said={phase.said} />
        ) : (
          <Text style={{ fontSize: type.title.size, lineHeight: type.title.line, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>{lines.main}</Text>
        )}
        {lines.below === undefined ? null : (
          <Text numberOfLines={1} style={quiet}>
            {lines.below}
          </Text>
        )}
      </View>
    </View>
  );
}

/**
 * An agent asking before it acts: its mark, the question and why, then the answers with the ring on one. A question
 * takes the keys, so it stands on Ristretto's raised step, whole, with a hairline round it: over a black app a shade
 * would be black on black, the app's words showing through.
 */
function Ask({ ask }: { ask: TvVoiceAsk }): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  return (
    <View
      testID="tv-voice-ask"
      style={{
        width: tv.detail.question,
        padding: space.xl,
        borderRadius: tv.tile.radius,
        borderWidth: 1,
        borderColor: TRUE_BLACK.hairline,
        backgroundColor: TRUE_BLACK.raised,
        flexDirection: "column",
        alignItems: "center",
        gap: space.inset,
      }}
    >
      <VoiceDisc glyph={SCENE} mauve />
      <Text style={{ fontSize: type.title.size, lineHeight: type.title.line, fontWeight: WEIGHT.semibold, textAlign: "center", color: COLORS.ink }}>
        {ask.question}
      </Text>
      <Text style={{ fontSize: type.body.size, lineHeight: type.body.line, textAlign: "center", color: COLORS.muted }}>{ask.about}</Text>
      <View style={{ paddingTop: space.m }}>
        <TvChoices buttons={ask.buttons} at={ask.at} colors={COLORS} onPress={ask.onPress} />
      </View>
    </View>
  );
}
