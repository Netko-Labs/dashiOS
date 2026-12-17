/**
 * The login screen on a TV (docs/tv/design.md, "Signing in"; decisions.md D1702, D1712): @dashi/ui's TvLogin with what
 * greetd asks, everyone who can sign in, and the home as dashi-home tells it. main.tsx loads it only on a TV (tv.ts).
 */

import { type Home, tilesShown } from "@dashi/home";
import type { PowerAction } from "@dashi/ui";
import { type TvAnswer, TvLogin, type TvPerson, type TvPhase } from "@dashi/ui/tv";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { type LoginAccess, useLoginAccess } from "./access.ts";
import { formatDay, formatTime } from "./clock.ts";
import { useDisplay } from "./display.ts";
import type { LoginState } from "./greetd/index.ts";
import { pinWorks } from "./pin.ts";
import type { Session } from "./sessions.ts";
import { hintFor, type SignInOptions, useNow, useSignIn } from "./sign-in.ts";

/** What greetd is doing, as the TV's keys need to know it. */
export function phaseOf(state: LoginState): TvPhase {
  switch (state.kind) {
    case "idle":
      return "asking";
    case "prompt":
      return state.wrong ? "wrong" : "asking";
    case "checking":
    case "started":
      return "busy";
    case "error":
      return "failed";
  }
}

/** The line under what is typed. PAM asks for a password either way; what it says itself (the PIN was turned off) comes first. */
export function tvHint(state: LoginState, session: Session, by: TvAnswer): string {
  if (state.kind !== "prompt") return hintFor(state, session, true).hint;
  if (state.notice) return state.notice;
  if (by === "pin") return state.wrong ? "Wrong PIN. Try again." : "Enter your PIN";
  return hintFor(state, session, true).hint;
}

/** As it is told once the next answer is begun: what was wrong with the last one is over. `begun`: the state it was typed in. */
export const sinceTyped = (state: LoginState, begun: LoginState | null): LoginState =>
  state.kind === "prompt" && state === begun ? { ...state, wrong: false } : state;

export interface TvGreeterProps extends SignInOptions {
  home: Home;
  access: LoginAccess;
  onPower: (what: PowerAction) => void;
}

export function TvGreeter({ home, access, onPower, ...options }: TvGreeterProps): ReactNode {
  const now = useNow();
  const { state: told, user, session, value, setValue, placeholder, secure, submit, choose } = useSignIn(options);
  const [begun, setBegun] = useState<LoginState | null>(null);
  const state = sinceTyped(told, begun);
  // Read again each time greetd answers: the fifth wrong PIN turns it off.
  const people = options.users.map((each): TvPerson => ({ key: each.name, name: each.displayName, picture: each.picture, pin: pinWorks(each.uid) }));
  return (
    <TvLogin
      day={formatDay(now)}
      time={formatTime(now)}
      display={useDisplay()}
      people={people}
      chosen={user?.name ?? null}
      onChoose={choose}
      value={value}
      onChangeText={(text) => {
        if (text !== "") setBegun(told);
        setValue(text);
      }}
      onSubmit={submit}
      placeholder={placeholder}
      secure={secure}
      submit="Sign In"
      hint={(by) => tvHint(state, session, by)}
      phase={phaseOf(state)}
      home={{ tiles: tilesShown(useSyncExternalStore(home.subscribe, home.get)), onAct: home.act }}
      onPower={onPower}
      access={{ choices: useLoginAccess(access), onChange: access.change, switches: ["increaseContrast"] }}
    />
  );
}
