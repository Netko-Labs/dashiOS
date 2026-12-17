/** Who signs in: a row of faces, five at a time, the ring's one in the middle when there are more. */

import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { CHEVRON_LEFT, CHEVRON_RIGHT } from "../../glyphs.ts";
import { FaceBead } from "../../sign-in/face.tsx";
import type { Person } from "../../sign-in/people.tsx";
import { type LoginColors, pill, useType, WEIGHT } from "../../theme/index.ts";
import { SHOWN, windowStart } from "./measures.ts";
import { Ring } from "./ring.tsx";
import { useTv } from "./unit.tsx";

export interface FacesProps {
  people: readonly Person[];
  /** The one the window is centred on. */
  centre: number;
  /** The one with the ring. */
  at: number | null;
  colors: LoginColors;
  display: boolean;
  onPress: (index: number) => void;
}

export function Faces({ people, centre, at, colors, display, onPress }: FacesProps): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const { size, pitch } = tv.face;
  const shown = SHOWN.faces;
  const first = windowStart(people.length, centre, shown);
  return (
    <View testID="tv-people" style={{ flexDirection: "row" }}>
      {people.slice(first, first + shown).map((person, offset) => {
        const index = first + offset;
        const lit = at === index;
        return (
          <View
            key={person.key}
            testID={`tv-person-${person.key}`}
            onPress={() => onPress(index)}
            accessibilityRole="button"
            accessibilityLabel={person.name}
            accessibilityState={{ selected: lit }}
            style={{ width: pitch, flexDirection: "column", alignItems: "center", gap: space.inset }}
          >
            <View>
              <FaceBead name={person.name} picture={person.picture} size={size} colors={colors} display={display} testID={`tv-face-${person.key}`} />
              {lit ? <Ring radius={pill(size)} colors={colors} /> : null}
            </View>
            <View style={{ maxWidth: pitch - space.m }}>
              <Text
                numberOfLines={1}
                style={{
                  fontSize: type.heading.size,
                  lineHeight: type.heading.line,
                  fontWeight: lit ? WEIGHT.semibold : WEIGHT.regular,
                  color: lit ? colors.ink : colors.muted,
                }}
              >
                {person.name}
              </Text>
            </View>
          </View>
        );
      })}
      {first > 0 ? <More side="left" colors={colors} /> : null}
      {first + shown < people.length ? <More side="right" colors={colors} /> : null}
    </View>
  );
}

/** There are more people past this end. */
function More({ side, colors }: { side: "left" | "right"; colors: LoginColors }): ReactNode {
  const { size, more } = useTv().tv.face;
  return (
    <View testID={`tv-more-${side}`} style={{ position: "absolute", [side]: -more, top: (size - more) / 2 }}>
      <Svg markup={side === "left" ? CHEVRON_LEFT : CHEVRON_RIGHT} size={more} color={colors.muted} />
    </View>
  );
}
