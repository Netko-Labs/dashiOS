/**
 * The password field (LK-4's table, decisions.md D983): `LOCK_SCREEN.reach.field` big, `fieldRadius` round, a
 * wash of white under the glass edge; while it has the keyboard its edge is the focus ring's lavender, after a
 * wrong password red's ink. At its end the go button, a `go` disc of the words' colour under an arrow (white
 * by day, black by night), a check while the password is checked. Before it, an eye that shows what was typed
 * and hides it again (D1164): for a person who can't see the dots or isn't sure of the keys. It hides again
 * whenever the field goes (back to rest, signed in). Esc is the host's (back to rest). It only shows: what the
 * password means is the host's.
 */

import { Svg, TextInput, View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { ARROW_RIGHT, CHECK, EYE, EYE_OFF } from "../glyphs.ts";
import { CLEAR, LOCK_SCREEN, type LoginColors, pill, SPACE, TYPE, useIncreaseContrast, useType } from "../theme/index.ts";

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
  /** Pressing the field does this in place of typing in it: on a TV the keys come up, and the screen keeps the keyboard. */
  onTouch?: (() => void) | undefined;
  /** Its width while it grows in (LK-4: from 96 %); the field's own otherwise. */
  width?: number;
  testID?: string;
}

const { field, fieldRadius, go } = LOCK_SCREEN.reach;

/** The reveal: an eye `go` wide before the go button, its glyph the size of the field's secondary words. */
export const REVEAL = { width: go, glyph: TYPE.body.size } as const;

export function SignInField(props: SignInFieldProps): ReactNode {
  const { colors, wrong, width = field.width, testID = "login-field" } = props;
  const ring = wrong ? colors.wrong : colors.focusRing;
  const [shown, setShown] = useState(false);
  const inset = (field.height - go) / 2;
  const type = useType();
  // Increase contrast (D1162): the field's edge in the sub, which holds 3:1 and more on the sheet.
  const edge = useIncreaseContrast() ? colors.muted : colors.edge;
  return (
    <View style={{ width, height: field.height, flexDirection: "row", alignItems: "center" }}>
      <TextInput
        testID={testID}
        value={props.value}
        autoFocus={props.onTouch ? false : (props.autoFocus ?? true)}
        secureTextEntry={props.secure && !shown}
        placeholder={props.placeholder}
        accessibilityLabel={props.placeholder}
        onChangeText={props.onChangeText}
        onSubmitEditing={props.onSubmit}
        onKeyPress={(key) => {
          if (key === "Escape") props.onEscape?.();
        }}
        style={{
          flex: 1,
          height: field.height,
          paddingLeft: SPACE.button,
          paddingRight: go + (props.secure ? REVEAL.width : 0) + SPACE.s,
          borderRadius: fieldRadius,
          backgroundColor: colors.field,
          borderColor: wrong ? colors.wrong : edge,
          focusBorderColor: ring,
          fontSize: type.body.size,
          color: colors.ink,
          placeholderColor: colors.muted,
        }}
      />
      {props.onTouch ? (
        <View testID="login-field-touch" onPress={props.onTouch} style={{ position: "absolute", left: 0, top: 0, width, height: field.height }} />
      ) : null}
      {props.secure ? <Reveal shown={shown} right={inset + go} colors={colors} onToggle={() => setShown(!shown)} /> : null}
      <View
        testID="login-go"
        accessibilityRole="button"
        accessibilityLabel={props.checking ? "Checking" : "Unlock"}
        onPress={props.onSubmit}
        style={{
          position: "absolute",
          right: inset,
          width: go,
          height: go,
          borderRadius: pill(go),
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.ink,
          borderColor: CLEAR,
        }}
      >
        <Svg markup={props.checking ? CHECK : ARROW_RIGHT} size={TYPE.secondary.size} color={colors.onInk} />
      </View>
    </View>
  );
}

/** The eye: the password in letters, or as dots again. */
function Reveal({ shown, right, colors, onToggle }: { shown: boolean; right: number; colors: LoginColors; onToggle: () => void }): ReactNode {
  return (
    <View
      testID="login-reveal"
      focusable
      accessibilityRole="button"
      accessibilityLabel={shown ? "Hide password" : "Show password"}
      accessibilityState={{ checked: shown }}
      onPress={onToggle}
      style={{
        position: "absolute",
        right,
        width: REVEAL.width,
        height: go,
        borderRadius: pill(go),
        alignItems: "center",
        justifyContent: "center",
        focusRingColor: colors.focusRing,
      }}
    >
      <Svg markup={shown ? EYE_OFF : EYE} size={REVEAL.glyph} color={colors.muted} />
    </View>
  );
}
