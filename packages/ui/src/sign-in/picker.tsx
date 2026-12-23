/**
 * Who signs in (LK-13, decisions.md D1832): the chosen person in the middle, large, right over the field, the others
 * smaller and dimmer to both sides with their names, at most five faces at once; choosing another slides the row. The
 * chosen face wears no ring: the field has it, so what is typed plainly goes to who is over it. The arrows are the
 * host's.
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { faceGround, LOGIN_SCREEN, type LoginColors, type PickerPlace, pill, WEIGHT } from "../theme/index.ts";
import { FaceBead } from "./face.tsx";
import { useGlide } from "./lib/glide.ts";
import { between, placesOf } from "./lib/places.ts";
import { useRingReport } from "./lib/ring.ts";
import type { LoginUnit } from "./lib/unit.ts";
import type { Person } from "./types.ts";

const { signIn, nameRoom, motion } = LOGIN_SCREEN;

export interface UserPickerProps {
  people: readonly Person[];
  chosen: string | null;
  onChoose: (key: string) => void;
  colors: LoginColors;
  display: boolean;
  unit: LoginUnit;
  /** The screen's width: the row stands in its middle. */
  width: number;
  /** Where the row's top is. */
  top: number;
  /** Reduce Motion: the row is there at once. */
  still: boolean;
}

export function UserPicker({ people, chosen, onChoose, colors, display, unit, width, top, still }: UserPickerProps): ReactNode {
  const at = Math.max(
    0,
    people.findIndex((person) => person.key === chosen),
  );
  const target = placesOf(at, people.length);
  const places = useGlide({ target, id: `${at}:${people.length}`, between, ms: motion.slideMs, still });
  return (
    <View testID="login-people" accessibilityLabel="Who is logging in" style={{ position: "absolute", left: 0, top, width, height: unit.at(signIn.picker) }}>
      {people.map((person, index) => {
        const place = places[index];
        if (!place || place.opacity <= 0) return null;
        return (
          <Face
            key={person.key}
            person={person}
            place={place}
            isChosen={index === at}
            colors={colors}
            display={display}
            unit={unit}
            middle={width / 2}
            onPress={() => onChoose(person.key)}
          />
        );
      })}
    </View>
  );
}

interface FaceProps {
  person: Person;
  place: PickerPlace;
  isChosen: boolean;
  colors: LoginColors;
  display: boolean;
  unit: LoginUnit;
  middle: number;
  onPress: () => void;
}

/** One person: their face and their name under it, both pressed to choose them unless they are the one. */
function Face({ person, place, isChosen, colors, display, unit, middle, onPress }: FaceProps) {
  const box = unit.at(signIn.face);
  const size = unit.at(signIn.face * place.size);
  const name = unit.words(signIn.name);
  const room = unit.at(isChosen ? nameRoom.chosen : nameRoom.neighbour);
  const press = isChosen ? {} : { onPress };
  const ring = useRingReport(`login-person-${person.key}`);
  return (
    <View
      style={{ position: "absolute", left: middle + unit.at(place.x) - box / 2, top: 0, width: box, height: unit.at(signIn.picker), opacity: place.opacity }}
    >
      <View
        testID={`login-person-${person.key}`}
        focusable={!isChosen}
        {...ring}
        accessibilityRole="button"
        accessibilityLabel={person.name}
        accessibilityState={{ selected: isChosen }}
        {...press}
        style={{ position: "absolute", left: (box - size) / 2, top: (box - size) / 2, width: size, height: size, borderRadius: pill(size) }}
      >
        <FaceBead
          name={person.name}
          picture={person.picture}
          size={size}
          colors={colors}
          display={display}
          ground={faceGround(person.colour ?? 0)}
          testID={`login-person-face-${person.key}`}
        />
      </View>
      <View {...press} style={{ position: "absolute", left: (box - room) / 2, top: unit.at(signIn.nameTop - place.lift), width: room, alignItems: "center" }}>
        <Text
          numberOfLines={1}
          style={{
            fontSize: name.fontSize * place.words,
            lineHeight: name.lineHeight * place.words,
            fontWeight: WEIGHT.semibold,
            color: colors.ink,
            textAlign: "center",
          }}
        >
          {person.name}
        </Text>
      </View>
    </View>
  );
}
