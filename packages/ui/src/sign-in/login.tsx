/**
 * The login screen (LK-3, LK-13; decisions.md D1832): two steps over the default wallpaper's Dark, since nobody has
 * chosen a mode. At rest the wallpaper is whole, with the clock and the cards (`LoginRest`); any key or a press frosts
 * it and asks who and their password (`LoginAsk`). Every other screen shows the wallpaper alone and frosts with it
 * (`LoginBackdrop`). It only shows: the step, the keys, greetd's questions and power are the greeter's.
 */

import { View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { Appearance, LOGIN_SCREEN, loginColors, useTextSize } from "../theme/index.ts";
import { useGlide } from "./lib/glide.ts";
import { loginUnit } from "./lib/unit.ts";
import { LoginAsk, type LoginMenu } from "./login-ask.tsx";
import { LoginRest } from "./login-rest.tsx";
import { SignInSheet } from "./sheet.tsx";
import type { LoginBackdropProps, LoginScreenProps } from "./types.ts";

interface Size {
  width: number;
  height: number;
}

const mix = (from: number, to: number, t: number): number => from + (to - from) * t;

export function LoginScreen(props: LoginScreenProps): ReactNode {
  const colors = loginColors("dark");
  const [screen, setScreen] = useState<Size | null>(null);
  const isResting = props.step === "rest";
  const asked = useGlide({ target: isResting ? 0 : 1, id: props.step, between: mix, ms: LOGIN_SCREEN.motion.stepMs, still: props.still ?? false });
  const textSize = useTextSize();
  const unit = screen ? loginUnit(screen, textSize) : null;
  const [menu, setMenu] = useState<LoginMenu | null>(null);
  /** Esc closes an open menu first; going back closes it too. */
  const back = (): void => {
    setMenu(null);
    props.onBack();
  };
  const escape = menu ? () => setMenu(null) : back;
  // The rest is gone halfway through, before what comes over it can be read.
  const rest = Math.max(0, 1 - 2 * asked);
  return (
    <Appearance dark>
      <View
        testID="login-screen"
        onLayout={(bounds) => setScreen({ width: bounds.width, height: bounds.height })}
        onWindowKeyDown={(key) => (menu && key.key === "escape" ? escape() : props.onKey(key))}
        {...(isResting ? { onPress: props.onWake, accessibilityLabel: `${props.time}, ${props.day}. Press any key to log in.` } : {})}
        style={{ flex: 1 }}
      >
        <SignInSheet mode="dark" colors={colors} frosted={!isResting} solid={props.solid === true}>
          {unit && rest > 0 ? (
            <LoginRest day={props.day} time={props.time} display={props.display} cards={props.cards} colors={colors} unit={unit} opacity={rest} />
          ) : null}
          {unit && screen && !isResting ? (
            <LoginAsk {...props} colors={colors} unit={unit} screen={screen} opacity={asked} menu={menu} onMenu={setMenu} onBack={back} onEscape={escape} />
          ) : null}
        </SignInSheet>
      </View>
    </Appearance>
  );
}

/** Every other screen of the login screen: its wallpaper alone, frosted with the one that asks (LK-3, MS-6). */
export function LoginBackdrop({ frosted, solid = false, onWake, testID = "login-backdrop" }: LoginBackdropProps): ReactNode {
  return (
    <Appearance dark>
      <View testID={testID} {...(frosted ? {} : { onPress: onWake })} style={{ flex: 1 }}>
        <SignInSheet mode="dark" colors={loginColors("dark")} frosted={frosted} solid={solid} />
      </View>
    </Appearance>
  );
}
