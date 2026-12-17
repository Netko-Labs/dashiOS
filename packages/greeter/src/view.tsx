/**
 * The login screen (LK-3, decisions.md D986): the lock's reach state with everyone in the people list, in Dark
 * (nobody has signed in to choose a mode): @dashi/ui's LoginScreen with what greetd asks, the person chosen (the
 * last one, else the first) in the middle, everyone at the bottom left, the session to start under the line.
 * The clock ticks every second; the other screens show the sheet and the clock (`Backdrop`).
 */

import { LoginBackdrop, LoginChip, LoginScreen, type Person, type PowerAction } from "@dashi/ui";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { LOGIN_SWITCHES, LoginAccess, useLoginAccess } from "./access.ts";
import { formatDay, formatTime } from "./clock.ts";
import { useDisplay } from "./display.ts";
import type { LoginState } from "./greetd/index.ts";
import type { Session } from "./sessions.ts";
import type { User } from "./users.ts";

export interface LoginStore {
  subscribe(listener: () => void): () => void;
  get(): LoginState;
  begin(user: User, session: Session): void;
  choose(session: Session): void;
  answer(text: string): void;
}

export interface GreeterProps {
  users: User[];
  sessions: Session[];
  initialUser: User | null;
  initialSession: Session;
  login: LoginStore;
  onPower: (what: PowerAction) => void;
  /** The Accessibility bead's choices for the login screen itself (D1164); none: no bead. */
  access?: LoginAccess;
  /** On a TV: the keys are on the screen, for a remote (tv.ts). */
  tv?: boolean;
}

/** The clock reads the time this often. */
const TICK_MS = 1000;

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** The line under the field for each moment of a login. */
export function hintFor(state: LoginState, session: Session, tv = false): { hint: string; error: boolean } {
  switch (state.kind) {
    case "idle":
      return { hint: "", error: false };
    case "prompt":
      if (state.wrong) return { hint: state.secret ? "Wrong password. Try again." : "That didn't work. Try again.", error: true };
      return { hint: state.notice ?? (state.secret ? "Enter your password" : state.message), error: false };
    case "checking":
      return { hint: "Checking…", error: false };
    case "started":
      return { hint: `Starting ${session.name}…`, error: false };
    case "error":
      return { hint: `${state.message} ${tv ? "Choose Sign In" : "Press Return"} to try again.`, error: true };
  }
}

export function Greeter({ users, sessions, initialUser, initialSession, login, onPower, access, tv = false }: GreeterProps): ReactNode {
  const now = useNow();
  const choices = useAccess(access);
  const state = useSyncExternalStore(login.subscribe, login.get);
  const [user, setUser] = useState<User | null>(initialUser ?? users[0] ?? null);
  const [session, setSession] = useState<Session>(initialSession);
  const [value, setValue] = useState("");

  // A new person starts a new login; a new session is only `choose`n, so `session` is not a dependency.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    if (user) login.begin(user, session);
  }, [user, login]);

  const display = useDisplay();
  const people: Person[] = users.map((each) => ({ key: each.name, name: each.displayName, picture: each.picture }));
  const { hint, error } = user ? hintFor(state, session, tv) : { hint: "No one can log in on this computer.", error: true };
  const nextSession = (): void => {
    const next = sessions[(sessions.indexOf(session) + 1) % sessions.length] ?? session;
    setSession(next);
    login.choose(next);
  };
  return (
    <LoginScreen
      day={formatDay(now)}
      time={formatTime(now)}
      display={display}
      name={user?.displayName ?? "Dashi"}
      picture={user?.picture}
      value={value}
      onChangeText={setValue}
      onSubmit={() => {
        if (!user) return;
        if (state.kind === "error") return login.begin(user, session);
        if (state.kind !== "prompt") return;
        login.answer(value);
        setValue("");
      }}
      placeholder={state.kind === "prompt" ? state.message : "Password"}
      secure={state.kind !== "prompt" || state.secret}
      hint={hint}
      error={error}
      below={
        sessions.length > 1 && !tv ? (
          <LoginChip testID="greeter-session" label={session.name} accessibilityLabel={`Session: ${session.name}`} onPress={nextSession} />
        ) : undefined
      }
      people={people}
      chosen={user?.name ?? null}
      onChoose={(key) => {
        const chosen = users.find((each) => each.name === key);
        if (!chosen || chosen.name === user?.name) return;
        setValue("");
        setUser(chosen);
      }}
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
