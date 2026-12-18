/**
 * You and the field (LK-4's table, decisions.md D983): the face, the name `nameGap` under it, the field
 * `fieldGap` under the name and the line `lineGap` under the field, centred. The lock moves it from the foot
 * to the middle as the person reaches, the face growing and the field fading and growing in, so every one of
 * those is the host's to say; the login screen shows it settled.
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { LOCK_SCREEN, type LoginColors, useType } from "../theme/index.ts";
import { Breath } from "./breath.tsx";
import { FaceBead, FaceName } from "./face.tsx";
import { SignInField, type SignInFieldProps } from "./field.tsx";

export interface SignInMiddleProps {
  name: string;
  picture?: string | undefined;
  display: boolean;
  colors: LoginColors;
  /** The face's size now (LOCK_SCREEN.reach.face settled). */
  face?: number;
  /** The name's distance under the face now. */
  nameGap?: number;
  field: Omit<SignInFieldProps, "colors" | "width">;
  /** The line under the field, and whether it says a failure (red's ink). */
  hint: string;
  error: boolean;
  /** The field fading and growing in (LK-4: 120–280 ms), and shaken after a wrong password (points across). */
  fieldOpacity?: number;
  fieldWidth?: number;
  shake?: number;
  /** The face nodding "no" with the field's shake, points across (M3's jelly "no"). */
  nod?: number;
  /** The line and what follows it, arriving (160–300 ms). */
  lineOpacity?: number;
  /** Under the line: the login screen's session. */
  below?: ReactNode;
  /** A breath of glass behind the name (the lock over a person's photo, D995). */
  nameBreath?: boolean;
  /** At rest, the lock's one line `lineGap` under the name, on the name's breath (D995). */
  nameLine?: ReactNode;
}

const { reach, rest } = LOCK_SCREEN;

export function SignInMiddle(props: SignInMiddleProps): ReactNode {
  const { colors, fieldOpacity = 1, lineOpacity = 1, shake = 0, nod = 0 } = props;
  // Text size reaches the sign-in (D1164): the line under the field grows with it.
  const type = useType();
  return (
    <View testID="lock-who" style={{ flexDirection: "column", alignItems: "center" }}>
      <View style={{ left: nod }}>
        <FaceBead name={props.name} picture={props.picture} size={props.face ?? reach.face} colors={colors} display={props.display} />
      </View>
      <View style={{ marginTop: props.nameGap ?? reach.nameGap }}>
        <Breath on={props.nameBreath === true} testID="lock-breath-you">
          <FaceName name={props.name} colors={colors} />
          {props.nameLine ? <View style={{ marginTop: rest.lineGap, alignItems: "center" }}>{props.nameLine}</View> : null}
        </Breath>
      </View>
      {fieldOpacity > 0 ? (
        <View
          style={{ marginTop: reach.fieldGap, height: reach.field.height, alignItems: "center", justifyContent: "center", left: shake, opacity: fieldOpacity }}
        >
          <SignInField {...props.field} colors={colors} {...(props.fieldWidth === undefined ? {} : { width: props.fieldWidth })} />
        </View>
      ) : null}
      {fieldOpacity > 0 ? (
        <View
          testID="login-hint"
          accessibilityLiveRegion={props.error ? "assertive" : "polite"}
          style={{ marginTop: reach.lineGap, alignItems: "center", opacity: lineOpacity }}
        >
          <Text style={{ fontSize: type.body.size, lineHeight: type.body.line, color: props.error ? colors.wrong : colors.muted }}>{props.hint}</Text>
          {props.below}
        </View>
      ) : null}
    </View>
  );
}
