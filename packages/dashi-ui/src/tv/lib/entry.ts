/**
 * Giving a PIN or a password with a remote, as a state: which keys show, where the ring is, and what a key does. Pure;
 * entry.tsx draws it, and the login screen, the lock (login.tsx) and every prompt (prompt.tsx) run it.
 *
 * A PIN comes first where one would answer. Back takes a character away, and held it takes them all; with nothing typed
 * it goes from the password's keys to the PIN's, then leaves.
 */

import { PIN_LENGTH } from "../../pin-pad.tsx";
import { chooseKey, KEYS_START, type KeysState, moveKeys, onSubmit, wideKeyOf } from "./keys-grid.ts";
import { choosePin, movePin, PIN_START, type PinKey } from "./pin-grid.ts";
import type { Edit, TvKey } from "./types.ts";

export type EntryState = { by: "pin"; at: PinKey } | { by: "password"; keys: KeysState };

/** What would answer. */
export interface Ways {
  pin: boolean;
  password: boolean;
}

export interface EntryWorld {
  ways: Ways;
  /** How many characters are typed. */
  typed: number;
  /** It is being checked: the keys wait. */
  busy: boolean;
}

export interface EntryStep {
  state: EntryState;
  edit?: Edit;
  /** Back, with nothing left to take back. */
  leaves?: boolean;
}

const BY_PIN: EntryState = { by: "pin", at: PIN_START };
const BY_PASSWORD: EntryState = { by: "password", keys: KEYS_START };

export const entryStart = (ways: Ways): EntryState => (ways.pin ? BY_PIN : BY_PASSWORD);

/** The ring on the last key: Return answers, and a failure is tried again. */
export const entryOnSubmit = (state: EntryState): EntryState =>
  state.by === "pin" ? { by: "pin", at: "submit" } : { by: "password", keys: onSubmit(state.keys) };

/** The keys that still make sense: a PIN that was turned off leaves the password. */
export const entrySettled = (state: EntryState, ways: Ways): EntryState => (state.by === "pin" && !ways.pin ? BY_PASSWORD : state);

/** A real keyboard: digits go on a PIN, and anything else means a password. */
function typeText(state: EntryState, text: string, { typed, ways }: EntryWorld): EntryStep {
  if (state.by === "pin" && /^\d+$/.test(text))
    return typed + text.length <= PIN_LENGTH.longest ? { state: entryOnSubmit(state), edit: { kind: "type", text } } : { state };
  if (!ways.password) return { state };
  return { state: entryOnSubmit(state.by === "pin" ? BY_PASSWORD : state), edit: { kind: "type", text } };
}

function choose(state: EntryState, held: boolean, { typed }: EntryWorld): EntryStep {
  if (state.by === "password") {
    // A held Center would fill the field with one letter; only Erase is worth holding.
    if (held && wideKeyOf(state.keys) !== "erase") return { state };
    const { state: keys, edit } = chooseKey(state.keys);
    return { state: { by: "password", keys }, ...(edit ? { edit } : {}) };
  }
  if (held && state.at !== "erase") return { state };
  if (state.at === "password") return { state: BY_PASSWORD, edit: { kind: "clear" } };
  const edit = choosePin(state.at, typed);
  return { state, ...(edit ? { edit } : {}) };
}

function back(state: EntryState, held: boolean, { typed, ways }: EntryWorld): EntryStep {
  if (typed > 0) return { state, edit: { kind: held ? "clear" : "erase" } };
  if (held) return { state };
  return state.by === "password" && ways.pin ? { state: BY_PIN } : { state, leaves: true };
}

export function entryStep(from: EntryState, key: TvKey, world: EntryWorld): EntryStep {
  const state = entrySettled(from, world.ways);
  if (key.kind === "move") {
    if (state.by === "pin") return { state: { by: "pin", at: movePin(state.at, key.direction, world.ways.password) } };
    return { state: { by: "password", keys: moveKeys(state.keys, key.direction) } };
  }
  if (world.busy) return { state };
  switch (key.kind) {
    case "choose":
      return choose(state, key.held, world);
    case "back":
      return back(state, key.held, world);
    case "backspace":
      return { state, edit: { kind: "erase" } };
    case "text":
      return typeText(state, key.text, world);
    default:
      return { state };
  }
}

/** What an edit leaves typed; null when it isn't one of the field's. */
export function edited(typed: string, edit: Edit): string | null {
  switch (edit.kind) {
    case "type":
      return typed + edit.text;
    case "erase":
      return [...typed].slice(0, -1).join("");
    case "clear":
      return "";
    case "submit":
      return null;
  }
}
