/**
 * A login as the screen sees it, the desktop's (view.tsx) and the TV's (tv-view.tsx) alike: who, the session, what is
 * typed, and what greetd asks. The store is main.tsx's, over greetd's conversation.
 */

import { useEffect, useState, useSyncExternalStore } from "react";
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

/** The clock reads the time this often. */
const TICK_MS = 1000;

export function useNow(): Date {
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

export interface SignInOptions {
  users: User[];
  initialUser: User | null;
  initialSession: Session;
  login: LoginStore;
}

export interface SignIn {
  state: LoginState;
  user: User | null;
  session: Session;
  value: string;
  setValue: (text: string) => void;
  /** What the field is for: greetd's question. */
  placeholder: string;
  /** Hide what is typed. */
  secure: boolean;
  submit: () => void;
  /** Someone else signs in. */
  choose: (name: string) => void;
  chooseSession: (session: Session) => void;
}

export function useSignIn({ users, initialUser, initialSession, login }: SignInOptions): SignIn {
  const state = useSyncExternalStore(login.subscribe, login.get);
  const [user, setUser] = useState<User | null>(initialUser ?? users[0] ?? null);
  const [session, setSession] = useState<Session>(initialSession);
  const [value, setValue] = useState("");

  // A new person starts a new login; a new session is only `choose`n, so `session` is not a dependency.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    if (user) login.begin(user, session);
  }, [user, login]);

  return {
    state,
    user,
    session,
    value,
    setValue,
    placeholder: state.kind === "prompt" ? state.message : "Password",
    secure: state.kind !== "prompt" || state.secret,
    submit: () => {
      if (!user) return;
      if (state.kind === "error") return login.begin(user, session);
      if (state.kind !== "prompt") return;
      login.answer(value);
      setValue("");
    },
    choose: (name) => {
      const chosen = users.find((each) => each.name === name);
      if (!chosen || chosen.name === user?.name) return;
      setValue("");
      setUser(chosen);
    },
    chooseSession: (next) => {
      setSession(next);
      login.choose(next);
    },
  };
}
