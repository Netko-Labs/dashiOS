/**
 * Words typed with a remote (a search), as a state: what is typed, where the ring is among the keys, and what a key
 * does. Pure; typing.tsx draws it. The login's keys (keys-grid.ts), without a PIN: Back takes a letter away, held it
 * takes them all, and with nothing typed it leaves.
 */

import { edited } from "./entry.ts";
import { chooseKey, KEYS_START, type KeysState, moveKeys, wideKeyOf } from "./keys-grid.ts";
import type { Edit, TvKey } from "./types.ts";

export interface TypingState {
  text: string;
  keys: KeysState;
}

export interface TypingStep {
  state: TypingState;
  /** The last key was chosen with something typed. */
  submits?: boolean;
  /** Back, with nothing left to take back. */
  leaves?: boolean;
}

export const TYPING_START: TypingState = { text: "", keys: KEYS_START };

function apply(state: TypingState, keys: KeysState, edit: Edit | null): TypingStep {
  if (edit?.kind === "submit") return { state: { ...state, keys }, ...(state.text.trim() === "" ? {} : { submits: true }) };
  return { state: { text: edit ? (edited(state.text, edit) ?? state.text) : state.text, keys } };
}

export function typingStep(state: TypingState, key: TvKey): TypingStep {
  switch (key.kind) {
    case "move":
      return { state: { ...state, keys: moveKeys(state.keys, key.direction) } };
    case "choose": {
      // A held Center would fill the field with one letter; only Erase is worth holding.
      if (key.held && wideKeyOf(state.keys) !== "erase") return { state };
      const chosen = chooseKey(state.keys);
      return apply(state, chosen.state, chosen.edit);
    }
    case "back":
      if (state.text === "") return key.held ? { state } : { state, leaves: true };
      return apply(state, state.keys, { kind: key.held ? "clear" : "erase" });
    case "backspace":
      return apply(state, state.keys, { kind: "erase" });
    case "text":
      return apply(state, state.keys, { kind: "type", text: key.text });
    default:
      return { state };
  }
}

/** The key at a row and a column pressed with a pointer: the ring goes there and it is chosen. */
export const typingPress = (state: TypingState, row: number, column: number): TypingStep =>
  typingStep({ ...state, keys: { ...state.keys, row, column } }, { kind: "choose", held: false });
