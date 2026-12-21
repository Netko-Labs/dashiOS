/** The gallery's lock and login page (LK-1 to LK-6): the ink clock, the sign-in's parts and the lock's cards, in the lock's look per mode. */

import {
  CHECK,
  FaceBead,
  GlassRoundButton,
  InkClock,
  LOCK_SCREEN,
  LockCardFrame,
  LoginChip,
  LoginPerson,
  loginColors,
  PowerBead,
  SignInField,
  SPACE,
  TYPE,
  useDark,
} from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { Exhibit, PageBody } from "../specimen.tsx";

const noop = (): void => {};

/** The sign-in's ground for the column's mode: Dark's always on the login screen, the mode's on the lock. */
function LoginGround({ children }: { children: (mode: "light" | "dark") => ReactNode }) {
  const mode = useDark() ? "dark" : "light";
  return (
    <View style={{ flexDirection: "column", alignItems: "center", gap: SPACE.gap, padding: SPACE.page, backgroundColor: loginColors(mode).ground }}>
      {children(mode)}
    </View>
  );
}

export function LoginPage() {
  return (
    <PageBody>
      <Exhibit title="The clock as ink" note="Reaching to sign in, the login screen and every screen not signing in: the date over the time, 40 tall (LK-4).">
        <LoginGround>
          {(mode) => <InkClock day="Tuesday, December 1" time="9:41" height={LOCK_SCREEN.reach.clock} color={loginColors(mode).ink} display={false} />}
        </LoginGround>
      </Exhibit>
      <Exhibit title="Signing in" note="The face on its bead, the field with its go button, power tucked away (LK-4).">
        <LoginGround>
          {(mode) => (
            <>
              <FaceBead name="Alex Kim" size={LOCK_SCREEN.reach.face} colors={loginColors(mode)} display={false} testID={`login:face:${mode}`} />
              <SignInField
                value=""
                onChangeText={noop}
                onSubmit={noop}
                colors={loginColors(mode)}
                placeholder="Password"
                secure
                wrong={false}
                autoFocus={false}
                testID={`login:field:${mode}`}
              />
              <PowerBead onPower={noop} colors={loginColors(mode)} />
            </>
          )}
        </LoginGround>
      </Exhibit>
      <Exhibit title="A card on the lock" note="Along the foot, 200 × 84: its label beside its glyph, one figure, one line (LK-9).">
        <LoginGround>
          {(mode) => (
            <LockCardFrame label="Up next at 10:30, busy, in 49 minutes" onPress={noop} testID={`login:card:${mode}`}>
              <Text style={{ fontSize: TYPE.caption.size, color: loginColors(mode).ink }}>UP NEXT</Text>
              <Text style={{ fontSize: TYPE.figure.size, color: loginColors(mode).ink }}>10:30</Text>
              <Text style={{ fontSize: TYPE.widget.body.size, color: loginColors(mode).muted }}>Busy · in 49 min</Text>
            </LockCardFrame>
          )}
        </LoginGround>
      </Exhibit>
      <Exhibit title="The login screen's parts" note="The session as a chip; a person to pick; a live card's button (LK-3, LK-6).">
        <LoginGround>
          {(mode) => (
            <>
              <LoginChip testID={`login:session:${mode}`} label="Dashi" accessibilityLabel="Session: Dashi" onPress={noop} colors={loginColors(mode)} />
              <LoginPerson testID={`login:person:${mode}`} name="Alex Kim" onPress={noop} colors={loginColors(mode)} />
              <GlassRoundButton glyph={CHECK} label="Done" onPress={noop} colors={loginColors(mode)} testID={`login:live-button:${mode}`} />
            </>
          )}
        </LoginGround>
      </Exhibit>
    </PageBody>
  );
}
