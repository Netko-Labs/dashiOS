/**
 * The password field (LK-4's table, decisions.md D983): `LOCK_SCREEN.reach.field` big, `fieldRadius` round, a
 * wash of white under the glass edge; while it has the keyboard its edge is the focus ring's lavender, after a
 * wrong password red's ink. At its end the go button, a `go` disc of the words' colour under an arrow (white
 * by day, black by night), a check while the password is checked. Before it, an eye that shows what was typed
 * and hides it again (D1164): for a person who can't see the dots or isn't sure of the keys. It hides again
 * whenever the field goes (back to rest, signed in). Esc is the host's (back to rest). It only shows: what the
 * password means is the host's.
 *
 * `waiting` (the login screen, D1832) is the field with nothing typed and the keyboard still the window's: a text field
 * keeps ← and → for its caret, and there they choose who signs in. It looks as it does with the keyboard, and the first
 * character the host puts in `value` makes it a text field that has it.
 */

import { Svg, Text, TextInput, View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { ARROW_RIGHT, CHECK, EYE, EYE_OFF } from "../glyphs.ts";
import { CLEAR, LOCK_SCREEN, type LoginColors, pill, SPACE, TYPE, useIncreaseContrast, useType } from "../theme/index.ts";
import { useRingReport } from "./lib/ring.ts";

export interface SignInFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  /** Esc in the field: the lock goes back to rest. */
  onEscape?: () => void;
  colors: LoginColors;
  placeholder: string;
  /** Hide what is typed (a password). */
  secure: boolean;
  /** The last password was wrong: the edge in red's ink. */
  wrong: boolean;
  /** Being checked: the arrow is a check. */
  checking?: boolean;
  /** Takes the keyboard when it appears (the lock reaching, the login screen). */
  autoFocus?: boolean;
  /** Its width while it grows in (LK-4: from 96 %); the field's own otherwise. */
  width?: number;
  /** Nothing typed yet, and the keyboard is the window's: it only looks like a field. */
  waiting?: boolean;
  /** Another control shows the focus ring: this one's is put away, unless it is red. */
  ringElsewhere?: boolean;
  /** Its measures: the lock's by default, the login screen's its own (LK-13). */
  size?: FieldSize;
  /** What the go button does, for a screen reader. */
  action?: string;
  testID?: string;
}

const { field, fieldRadius, go: lockGo } = LOCK_SCREEN.reach;

/** The reveal: an eye `go` wide before the go button, its glyph the size of the field's secondary words. */
export const REVEAL = { width: lockGo, glyph: TYPE.body.size } as const;

/** What the field is drawn with, in points. */
export interface FieldSize {
  height: number;
  radius: number;
  padding: number;
  /** The typed words' size. */
  words: number;
  /** The go button's disc and its arrow; the eye is as wide as the disc. */
  go: number;
  arrow: number;
  eye: number;
  /** A ring this wide around the field while no other control shows one, since what is typed goes to it; none: its edge is the ring while it has the keyboard. */
  ring?: number;
}

const LOCK_FIELD: Omit<FieldSize, "words"> = {
  height: field.height,
  radius: fieldRadius,
  padding: SPACE.button,
  go: lockGo,
  arrow: TYPE.secondary.size,
  eye: REVEAL.glyph,
};

export function SignInField(props: SignInFieldProps): ReactNode {
  const { colors, wrong, waiting = false, width = field.width, testID = "login-field" } = props;
  const ring = wrong ? colors.wrong : colors.focusRing;
  const [shown, setShown] = useState(false);
  const type = useType();
  const size = props.size ?? { ...LOCK_FIELD, words: type.body.size };
  const inset = (size.height - size.go) / 2;
  // Increase contrast (D1162): the field's edge in the sub, which holds 3:1 and more on the sheet.
  const edge = useIncreaseContrast() ? colors.muted : colors.edge;
  const isRinged = wrong || !props.ringElsewhere;
  const around = size.ring !== undefined && isRinged ? <Ring width={size.ring} radius={size.radius} color={ring} /> : null;
  const box = { flex: 1, height: size.height, paddingLeft: size.padding, borderRadius: size.radius, backgroundColor: colors.field } as const;
  if (waiting) {
    return (
      <View style={{ width, height: size.height, flexDirection: "row", alignItems: "center" }}>
        {around}
        <View
          testID={testID}
          accessibilityLabel={props.placeholder}
          style={{ ...box, borderWidth: 1, borderColor: around ? CLEAR : isRinged ? ring : edge, justifyContent: "center" }}
        >
          <Text style={{ fontSize: size.words, color: colors.muted }}>{props.placeholder}</Text>
        </View>
        <GoButton {...props} size={size} inset={inset} />
      </View>
    );
  }
  return (
    <View style={{ width, height: size.height, flexDirection: "row", alignItems: "center" }}>
      {around}
      <TextInput
        testID={testID}
        value={props.value}
        autoFocus={props.autoFocus ?? true}
        secureTextEntry={props.secure && !shown}
        placeholder={props.placeholder}
        accessibilityLabel={props.placeholder}
        onChangeText={props.onChangeText}
        onSubmitEditing={props.onSubmit}
        onKeyPress={(key) => {
          if (key === "Escape") props.onEscape?.();
        }}
        style={{
          ...box,
          paddingRight: size.go * (props.secure ? 2 : 1) + SPACE.s,
          borderColor: around ? CLEAR : wrong ? colors.wrong : edge,
          focusBorderColor: around ? CLEAR : ring,
          fontSize: size.words,
          color: colors.ink,
          placeholderColor: colors.muted,
        }}
      />
      {props.secure ? <Reveal shown={shown} onPress={() => setShown(!shown)} colors={colors} size={size} inset={inset} /> : null}
      <GoButton {...props} size={size} inset={inset} />
    </View>
  );
}

/** The ring outside the field's edge. */
function Ring({ width, radius, color }: { width: number; radius: number; color: string }) {
  // The host draws `borderWidth` 2 wide at most, but each edge's own width as it is.
  const widths = { borderTopWidth: width, borderBottomWidth: width, borderLeftWidth: width, borderRightWidth: width };
  return (
    <View
      testID="login-ring"
      style={{
        position: "absolute",
        left: -width,
        right: -width,
        top: -width,
        bottom: -width,
        borderRadius: radius + width,
        ...widths,
        borderColor: color,
      }}
    />
  );
}

/** The eye before the go button. */
function Reveal({ shown, onPress, colors, size, inset }: { shown: boolean; onPress: () => void; colors: LoginColors; size: FieldSize; inset: number }) {
  const ring = useRingReport("login-reveal");
  return (
    <View
      testID="login-reveal"
      focusable
      {...ring}
      accessibilityRole="button"
      accessibilityLabel={shown ? "Hide password" : "Show password"}
      accessibilityState={{ checked: shown }}
      onPress={onPress}
      style={{
        position: "absolute",
        right: inset + size.go,
        width: size.go,
        height: size.go,
        borderRadius: pill(size.go),
        alignItems: "center",
        justifyContent: "center",
        focusRingColor: colors.focusRing,
      }}
    >
      <Svg markup={shown ? EYE_OFF : EYE} size={size.eye} color={colors.muted} />
    </View>
  );
}

type GoButtonProps = Pick<SignInFieldProps, "onSubmit" | "colors" | "checking" | "action"> & { size: FieldSize; inset: number };

function GoButton({ onSubmit, colors, checking, action = "Unlock", size, inset }: GoButtonProps) {
  return (
    <View
      testID="login-go"
      accessibilityRole="button"
      accessibilityLabel={checking ? "Checking" : action}
      onPress={onSubmit}
      style={{
        position: "absolute",
        right: inset,
        width: size.go,
        height: size.go,
        borderRadius: pill(size.go),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.ink,
        borderColor: CLEAR,
      }}
    >
      <Svg markup={checking ? CHECK : ARROW_RIGHT} size={size.arrow} color={colors.onInk} />
    </View>
  );
}
