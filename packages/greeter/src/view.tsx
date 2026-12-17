/**
 * The login screen (LK-3, decisions.md D986): the lock's reach state with everyone in the people list, in Dark
 * (nobody has signed in to choose a mode): @dashi/ui's LoginScreen with what greetd asks, the person chosen (the
 * last one, else the first) in the middle, everyone at the bottom left, the session to start under the line.
 * The clock ticks every second; the other screens show the sheet and the clock (`Backdrop`).
 */

import { LoginBackdrop, LoginChip, LoginScreen, type Person, type PowerAction } from "@dashi/ui";
import type { ReactNode } from "react";
import { LOGIN_SWITCHES, LoginAccess, useLoginAccess } from "./access.ts";
import { formatDay, formatTime } from "./clock.ts";
import { useDisplay } from "./display.ts";
import type { Session } from "./sessions.ts";
import { hintFor, type SignInOptions, useNow, useSignIn } from "./sign-in.ts";

export interface GreeterProps extends SignInOptions {
  sessions: Session[];
  onPower: (what: PowerAction) => void;
  /** The Accessibility bead's choices for the login screen itself (D1164); none: no bead. */
  access?: LoginAccess;
  /** On a TV: keys on the screen, for a remote (tv.ts). */
  tv?: boolean;
}

export function Greeter({ sessions, onPower, access, tv = false, ...options }: GreeterProps): ReactNode {
  const { users } = options;
  const now = useNow();
  const choices = useAccess(access);
  const display = useDisplay();
  const { state, user, session, value, setValue, placeholder, secure, submit, choose, chooseSession } = useSignIn(options);
  const people: Person[] = users.map((each) => ({ key: each.name, name: each.displayName, picture: each.picture }));
  const { hint, error } = user ? hintFor(state, session, tv) : { hint: "No one can log in on this computer.", error: true };
  return (
    <LoginScreen
      day={formatDay(now)}
      time={formatTime(now)}
      display={display}
      name={user?.displayName ?? "Dashi"}
      picture={user?.picture}
      value={value}
      onChangeText={setValue}
      onSubmit={submit}
      placeholder={placeholder}
      secure={secure}
      hint={hint}
      error={error}
      below={
        sessions.length > 1 && !tv ? (
          <LoginChip
            testID="greeter-session"
            label={session.name}
            accessibilityLabel={`Session: ${session.name}`}
            onPress={() => chooseSession(sessions[(sessions.indexOf(session) + 1) % sessions.length] ?? session)}
          />
        ) : undefined
      }
      people={people}
      chosen={user?.name ?? null}
      onChoose={choose}
      onPower={onPower}
      keys={tv}
      {...(access && choices ? { access: { choices, onChange: access.change, switches: LOGIN_SWITCHES }, solid: choices.reduceTransparency } : {})}
    />
  );
}

/** A store nothing changes: the hook's stand-in without a bead. */
const NO_ACCESS = new LoginAccess();

/** The bead's choices, or none without a bead. */
function useAccess(access: LoginAccess | undefined) {
  const choices = useLoginAccess(access ?? NO_ACCESS);
  return access ? choices : null;
}

/** What the screens without the login form show: the sheet and the clock (LK-3, MS-6). */
export function Backdrop(): ReactNode {
  const now = useNow();
  const display = useDisplay();
  return <LoginBackdrop day={formatDay(now)} time={formatTime(now)} display={display} testID="greeter-backdrop" />;
}
