/**
 * The other people (LK-4's table, decisions.md D985): at the bottom left, `beadInset` in, only when there is
 * more than one, a row each, a `person` face and the name; the one signing in is marked (on the lock, "Locked").
 * Choosing another is the host's: the login screen signs them in instead.
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { CLEAR, LOCK_SCREEN, type LoginColors, RADIUS, SPACE, useType, WEIGHT } from "../theme/index.ts";
import { FaceBead } from "./face.tsx";
import { KeysRing } from "./lib/keys.tsx";

export interface Person {
  /** Stable for the list: the login name. */
  key: string;
  name: string;
  picture?: string | undefined;
}

export interface PeopleListProps {
  people: readonly Person[];
  /** Who is signing in now. */
  chosen: string | null;
  /** What the chosen one's row says under the name ("Locked" on the lock); nothing on the login screen. */
  chosenNote?: string;
  onChoose: (key: string) => void;
  colors: LoginColors;
  display: boolean;
  /** The row the remote's ring is on (the keys on screen, lib/keys.tsx). */
  ringed?: number | null;
}

export function PeopleList({ people, chosen, chosenNote, onChoose, colors, display, ringed = null }: PeopleListProps): ReactNode {
  const type = useType();
  if (people.length < 2) return null;
  const { person } = LOCK_SCREEN.reach;
  return (
    <View testID="login-people" style={{ flexDirection: "column", gap: SPACE.xs }}>
      {people.map((each, index) => (
        <View
          key={each.key}
          testID={`login-person-${each.key}`}
          focusable
          accessibilityRole="menuitem"
          accessibilityLabel={each.key === chosen && chosenNote ? `${each.name}, ${chosenNote}` : each.name}
          accessibilityState={{ selected: each.key === chosen }}
          onPress={() => onChoose(each.key)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: SPACE.m,
            padding: SPACE.xs,
            borderRadius: RADIUS.control,
            backgroundColor: each.key === chosen ? colors.button : CLEAR,
          }}
        >
          <FaceBead name={each.name} picture={each.picture} size={person} colors={colors} display={display} testID={`login-person-face-${each.key}`} />
          <View style={{ flexDirection: "column" }}>
            <Text style={{ fontSize: type.body.size, fontWeight: WEIGHT.semibold, color: colors.ink }}>{each.name}</Text>
            {each.key === chosen && chosenNote ? <Text style={{ fontSize: type.secondary.size, color: colors.muted }}>{chosenNote}</Text> : null}
          </View>
          {index === ringed ? <KeysRing radius={RADIUS.control} colors={colors} /> : null}
        </View>
      ))}
    </View>
  );
}
