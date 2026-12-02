/**
 * The password field (LK-4's table, decisions.md D983): `LOCK_SCREEN.reach.field` big, `fieldRadius` round, a
 * wash of white under the glass edge; while it has the keyboard its edge is the focus ring's lavender, after a
 * wrong password red's ink. At its end the go button, a `go` disc of the words' colour under an arrow (white
 * by day, black by night), a check while the password is checked. Esc is the host's
 * (back to rest). It only shows: what the password means is the host's.
 */

import { Svg, TextInput, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { ARROW_RIGHT, CHECK } from "../glyphs.ts";
import { CLEAR, LOCK_SCREEN, type LoginColors, pill, SPACE, TYPE } from "../theme/index.ts";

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
  testID?: string;
}

const { field, fieldRadius, go } = LOCK_SCREEN.reach;

export function SignInField(props: SignInFieldProps): ReactNode {
  const { colors, wrong, width = field.width, testID = "login-field" } = props;
  const ring = wrong ? colors.wrong : colors.focusRing;
  return (
    <View style={{ width, height: field.height, flexDirection: "row", alignItems: "center" }}>
      <TextInput
        testID={testID}
        value={props.value}
        autoFocus={props.autoFocus ?? true}
        secureTextEntry={props.secure}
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
          paddingRight: go + SPACE.s,
          borderRadius: fieldRadius,
          backgroundColor: colors.field,
          borderColor: wrong ? colors.wrong : colors.edge,
          focusBorderColor: ring,
          fontSize: TYPE.body.size,
          color: colors.ink,
          placeholderColor: colors.muted,
        }}
      />
      <View
        testID="login-go"
        accessibilityRole="button"
        accessibilityLabel={props.checking ? "Checking" : "Unlock"}
        onPress={props.onSubmit}
        style={{
          position: "absolute",
          right: (field.height - go) / 2,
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
