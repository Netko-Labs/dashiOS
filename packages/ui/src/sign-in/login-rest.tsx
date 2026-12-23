/**
 * The login screen's first step (LK-13, decisions.md D1832): the wallpaper whole, and at the bottom left the date, a big
 * light clock, a card or two (the weather, the battery) on the lock's paper glass, and "Press any key". Nobody's face
 * and nothing to press: the whole screen goes on. A card with nothing to say isn't given.
 */

import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { Frosted } from "../frosted.tsx";
import { LOGIN_SCREEN, type LoginColors, RISTRETTO, WEIGHT } from "../theme/index.ts";
import type { LoginUnit } from "./lib/unit.ts";
import type { LoginCard } from "./types.ts";

export interface LoginRestProps {
  day: string;
  time: string;
  display: boolean;
  cards: readonly LoginCard[];
  colors: LoginColors;
  unit: LoginUnit;
  opacity: number;
}

const { rest } = LOGIN_SCREEN;

export function LoginRest({ day, time, display, cards, colors, unit, opacity }: LoginRestProps): ReactNode {
  const light = display ? { fontFamily: "display" as const, fontWeight: WEIGHT.display.light } : {};
  return (
    <View testID="login-rest" style={{ position: "absolute", left: unit.at(rest.inset), bottom: unit.at(rest.inset), flexDirection: "column", opacity }}>
      <Text style={{ ...unit.words(rest.date), fontWeight: WEIGHT.semibold, color: colors.ink }}>{day}</Text>
      <View testID="login-clock" style={{ left: unit.at(rest.clock.nudge) }}>
        <Text style={{ fontSize: unit.at(rest.clock.size), lineHeight: unit.at(rest.clock.line), color: colors.ink, ...light }}>{time}</Text>
      </View>
      {cards.length > 0 ? (
        <View style={{ flexDirection: "row", gap: unit.at(rest.cardGap), marginTop: unit.at(rest.cardsAbove) }}>
          {cards.map((card) => (
            <Card key={card.key} card={card} display={display} colors={colors} unit={unit} />
          ))}
        </View>
      ) : null}
      <View style={{ marginTop: unit.at(rest.promptAbove) }}>
        <Text style={{ ...unit.words(rest.prompt), color: colors.ink }}>Press any key</Text>
      </View>
    </View>
  );
}

function Card({ card, display, colors, unit }: { card: LoginCard; display: boolean; colors: LoginColors; unit: LoginUnit }) {
  return (
    <Frosted
      level="paper"
      testID={`login-card-${card.key}`}
      accessibilityLabel={card.spoken}
      style={{
        width: unit.grown(rest.card.width),
        height: unit.grown(rest.card.height),
        paddingHorizontal: unit.grown(rest.card.paddingX),
        paddingVertical: unit.grown(rest.card.paddingY),
        borderRadius: unit.grown(rest.card.radius),
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: unit.grown(rest.card.glyphGap) }}>
        <Svg markup={card.glyph} size={unit.grown(rest.card.glyph)} color={RISTRETTO[card.colour].dark} />
        <Text numberOfLines={1} style={{ ...unit.words(rest.label), fontWeight: WEIGHT.semibold, color: colors.ink }}>
          {card.label}
        </Text>
      </View>
      <Text numberOfLines={1} style={{ ...unit.words(rest.figure), color: colors.ink, ...(display ? { fontFamily: "display" } : {}) }}>
        {card.figure}
      </Text>
      <Text numberOfLines={1} style={{ ...unit.words(rest.line), color: colors.muted }}>
        {card.line}
      </Text>
    </Frosted>
  );
}
