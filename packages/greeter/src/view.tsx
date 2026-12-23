/**
 * The login screen (LK-3, LK-13; decisions.md D1832): @dashios/ui's `LoginScreen` with who can log in, what greetd
 * asks, the cards and the clock; and the `Backdrop` every other screen shows. What is chosen and typed is the store's
 * (`sign-in.ts`), so either can close and open again without losing it.
 */

import { LoginBackdrop, LoginScreen, type Person, type PowerAction } from "@dashios/ui";
import type { ReactNode } from "react";
import type { LoginAccess } from "./access.ts";
import type { BatteryNow } from "./battery.ts";
import { cardsOf } from "./cards.ts";
import { formatDay, formatTime, useNow } from "./clock.ts";
import { useDisplay } from "./display.ts";
import type { LoginState } from "./greetd/index.ts";
import type { Session } from "./sessions.ts";
import type { SignIn } from "./sign-in.ts";
import { type Store, useStore } from "./store.ts";
import type { User } from "./users.ts";
import type { WeatherNow } from "./weather.ts";

export interface GreeterProps {
  users: readonly User[];
  sessions: readonly Session[];
  signIn: SignIn;
  /** The Accessibility bead's choices for the login screen itself (D1164). */
  access: LoginAccess;
  weather: Store<WeatherNow | null>;
  battery: Store<BatteryNow | null>;
  onPower: (what: PowerAction) => void;
}

const NO_ONE = { hint: "No one can log in on this computer.", error: true };
/** The first account's number: from there on, everyone's colour is theirs by their number, whoever else comes or goes. */
const FIRST_UID = 1000;

/** The line under the field for each moment of a login; the field itself says what it wants. */
export function hintFor(state: LoginState, session: Session): { hint: string; error: boolean } {
  switch (state.kind) {
    case "idle":
      return { hint: "", error: false };
    case "opening":
      return { hint: state.notice ?? "", error: false };
    case "prompt":
      if (state.wrong) return { hint: state.secret ? "Wrong password. Try again." : "That didn't work. Try again.", error: true };
      return { hint: state.notice ?? "", error: false };
    case "checking":
      return { hint: "Checking…", error: false };
    case "started":
      return { hint: `Starting ${session.name}…`, error: false };
    case "error":
      return { hint: `${state.message} Press Return to try again.`, error: true };
  }
}

const personOf = ({ name, displayName, picture, uid }: User): Person => ({ key: name, name: displayName, picture, colour: uid - FIRST_UID });

export function Greeter({ users, sessions, signIn, access, weather, battery, onPower }: GreeterProps): ReactNode {
  const now = useNow();
  const display = useDisplay();
  const choices = useStore(access);
  const { step, user, session, value, login } = useStore(signIn);
  const cards = cardsOf(useStore(weather), useStore(battery), now.getTime());
  const { hint, error } = user ? hintFor(login, session) : NO_ONE;
  return (
    <LoginScreen
      step={step}
      day={formatDay(now)}
      time={formatTime(now)}
      display={display}
      cards={cards}
      people={users.map(personOf)}
      chosen={user?.name ?? null}
      onChoose={signIn.choose}
      value={value}
      onChangeText={signIn.type}
      onSubmit={signIn.submit}
      placeholder={login.kind === "prompt" ? login.message : "Password"}
      secure={login.kind !== "prompt" || login.secret}
      checking={login.kind === "checking" || login.kind === "started"}
      hint={hint}
      error={error}
      {...(sessions.length > 1 ? { session: { name: session.name, onNext: signIn.nextSession } } : {})}
      onWake={signIn.wake}
      onBack={signIn.back}
      onKey={signIn.key}
      onPower={onPower}
      access={{ choices, onChange: access.change }}
      solid={choices.reduceTransparency}
      still={choices.reduceMotion}
    />
  );
}

/** What every other screen shows: the wallpaper, frosted with the one that asks (LK-3, MS-6). */
export function Backdrop({ signIn, access }: Pick<GreeterProps, "signIn" | "access">): ReactNode {
  const { step } = useStore(signIn);
  const { reduceTransparency } = useStore(access);
  return <LoginBackdrop frosted={step === "sign-in"} solid={reduceTransparency} onWake={signIn.wake} testID="greeter-backdrop" />;
}
