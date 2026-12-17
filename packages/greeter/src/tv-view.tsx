/**
 * The login screen on a TV (docs/tv/design.md, "Signing in"; decisions.md D1702): @dashi/ui's TvLogin with what greetd
 * asks, everyone who can sign in, and the home as dashi-home tells it. main.tsx loads it only on a TV (tv.ts).
 */

import type { Home, HomeState } from "@dashi/home";
import type { AccessChoices, Person, PowerAction } from "@dashi/ui";
import { TvLogin, type TvPhase, type TvTile } from "@dashi/ui/tv";
import { type ReactNode, useSyncExternalStore } from "react";
import { type LoginAccess, useLoginAccess } from "./access.ts";
import { formatDay, formatTime } from "./clock.ts";
import { useDisplay } from "./display.ts";
import type { LoginState } from "./greetd/index.ts";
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

/** The tiles to show. With the home not answering, what they last said may be false: they say that instead. */
export function tilesShown({ online, tiles }: HomeState): readonly TvTile[] {
  return online ? tiles : tiles.map((tile) => ({ ...tile, words: "Not answering", on: false, acts: false }));
}

/**
 * On a TV Contrast is one button for both: the field's edge, and the print out of the way (Reduce Transparency's solid
 * sheet), since from across a room it is the print that gets between the words.
 */
export const contrastOf = (change: Partial<AccessChoices>): Partial<AccessChoices> =>
  change.increaseContrast === undefined ? change : { ...change, reduceTransparency: change.increaseContrast };

export interface TvGreeterProps extends SignInOptions {
  home: Home;
  access: LoginAccess;
  onPower: (what: PowerAction) => void;
}

export function TvGreeter({ home, access, onPower, ...options }: TvGreeterProps): ReactNode {
  const now = useNow();
  const choices = useLoginAccess(access);
  const display = useDisplay();
  const tiles = tilesShown(useSyncExternalStore(home.subscribe, home.get));
  const { state, user, session, value, setValue, placeholder, secure, submit, choose } = useSignIn(options);
  const people: Person[] = options.users.map((each) => ({ key: each.name, name: each.displayName, picture: each.picture }));
  return (
    <TvLogin
      day={formatDay(now)}
      time={formatTime(now)}
      display={display}
      people={people}
      chosen={user?.name ?? null}
      onChoose={choose}
      value={value}
      onChangeText={setValue}
      onSubmit={submit}
      placeholder={placeholder}
      secure={secure}
      hint={hintFor(state, session, true).hint}
      phase={phaseOf(state)}
      home={{ tiles, onAct: home.act }}
      onPower={onPower}
      access={{ choices, onChange: (change) => access.change(contrastOf(change)), switches: ["increaseContrast"] }}
    />
  );
}
