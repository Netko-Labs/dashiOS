/**
 * The keys a remote types a password with: where the ring is among them, what a direction does to it and what choosing a key
 * types. Pure; `keys.tsx` draws it.
 *
 * Ten columns: the digits, then three rows of letters (or marks, the other page), then five wide keys. A direction
 * stops at the edge.
 */

import type { Direction, Edit } from "./types.ts";

export type KeysPage = "letters" | "marks";
export type WideKey = "shift" | "page" | "space" | "erase" | "submit";

export interface KeysState {
  row: number;
  /** 0 to 9; a wide key holds two. */
  column: number;
  page: KeysPage;
  /** The next letter is a capital. */
  shift: boolean;
}

const DIGITS = "1234567890";
/** Every printable ASCII character is on one page or the other, and two currencies. */
const CHARACTERS: Readonly<Record<KeysPage, readonly string[]>> = {
  letters: [DIGITS, "abcdefghij", "klmnopqrst", "uvwxyz-_.@"],
  marks: [DIGITS, "!\"#$%&'()*", "+,/:;<=>?[", "\\]^`{|}~£€"],
};
export const WIDE_KEYS: readonly WideKey[] = ["shift", "page", "space", "erase", "submit"];

/** Columns a wide key takes. */
const WIDE = 2;
const LAST_COLUMN = DIGITS.length - 1;
/** The wide keys' row. */
export const WIDE_ROW = CHARACTERS.letters.length;

/** The ring on the first letter. */
export const KEYS_START: KeysState = { row: 1, column: 0, page: "letters", shift: false };

/** The page's rows as they read now (capitals with shift). */
export function keyRows({ page, shift }: KeysState): string[][] {
  return CHARACTERS[page].map((row) => [...(shift && page === "letters" ? row.toUpperCase() : row)]);
}

/** The wide key under a column. */
export const wideAt = (column: number): number => Math.floor(column / WIDE);

/** The wide key the ring is on, if it is on one. */
export const wideKeyOf = (state: KeysState): WideKey | undefined => (state.row === WIDE_ROW ? WIDE_KEYS[wideAt(state.column)] : undefined);

/** The ring on Sign In: where typing on a real keyboard leaves it, so Return signs in. */
export const onSubmit = (state: KeysState): KeysState => ({ ...state, row: WIDE_ROW, column: WIDE_KEYS.indexOf("submit") * WIDE });

/** One step of the ring. */
export function moveKeys(state: KeysState, direction: Direction): KeysState {
  const step = direction === "up" || direction === "left" ? -1 : 1;
  if (direction === "up" || direction === "down") return { ...state, row: Math.min(WIDE_ROW, Math.max(0, state.row + step)) };
  const wide = state.row === WIDE_ROW;
  const from = wide ? wideAt(state.column) * WIDE : state.column;
  const to = from + step * (wide ? WIDE : 1);
  return to < 0 || to > LAST_COLUMN ? state : { ...state, column: to };
}

/** The key under the ring, chosen: the state after it and what it does to the field, if anything. */
export function chooseKey(state: KeysState): { state: KeysState; edit: Edit | null } {
  if (state.row === WIDE_ROW) return chooseWide(state, wideKeyOf(state));
  const text = keyRows(state)[state.row]?.[state.column];
  if (text === undefined) return { state, edit: null };
  // Shift is for one letter; a digit leaves it on.
  const spent = state.shift && text !== text.toLowerCase();
  return { state: spent ? { ...state, shift: false } : state, edit: { kind: "type", text } };
}

function chooseWide(state: KeysState, key: WideKey | undefined): { state: KeysState; edit: Edit | null } {
  switch (key) {
    case "shift":
      return { state: { ...state, page: "letters", shift: !state.shift }, edit: null };
    case "page":
      return { state: { ...state, page: state.page === "letters" ? "marks" : "letters", shift: false }, edit: null };
    case "space":
      return { state, edit: { kind: "type", text: " " } };
    case "erase":
      return { state, edit: { kind: "erase" } };
    case "submit":
      return { state, edit: { kind: "submit" } };
    case undefined:
      return { state, edit: null };
  }
}
