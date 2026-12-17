/**
 * Signing in with four directions and a button (a TV's remote): where the ring is among the keys on screen, what a
 * direction does to it and what choosing a key types. Pure; `../keys.tsx` draws it.
 *
 * Ten columns: the digits, then three rows of letters (or marks, the other page), then five wide keys. A direction
 * stops at the edge. Left of the keys are the people, when there are more than one.
 */

export type KeysDirection = "up" | "down" | "left" | "right";
export type KeysPage = "letters" | "marks";
export type WideKey = "shift" | "page" | "space" | "erase" | "submit";

export interface KeysState {
  /** Who signs in has the ring: their place in the list; null: the keys have it. */
  person: number | null;
  row: number;
  /** 0 to 9; a wide key holds two. */
  column: number;
  page: KeysPage;
  /** The next letter is a capital. */
  shift: boolean;
}

/** What choosing does, for the host. */
export type KeysEdit = { kind: "type"; text: string } | { kind: "erase" } | { kind: "submit" } | { kind: "person"; index: number };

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
export const KEYS_START: KeysState = { person: null, row: 1, column: 0, page: "letters", shift: false };

/** The page's rows as they read now (capitals with shift). */
export function keyRows({ page, shift }: KeysState): string[][] {
  return CHARACTERS[page].map((row) => [...(shift && page === "letters" ? row.toUpperCase() : row)]);
}

/** The wide key under a column. */
export const wideAt = (column: number): number => Math.floor(column / WIDE);

/** The ring on Erase, the one key that repeats while it is held. */
export const isErase = (state: KeysState): boolean => state.person === null && state.row === WIDE_ROW && WIDE_KEYS[wideAt(state.column)] === "erase";

/** The ring on Sign In: where typing on a real keyboard leaves it, so Return signs in. */
export const onSubmit = (state: KeysState): KeysState => ({ ...state, person: null, row: WIDE_ROW, column: WIDE_KEYS.indexOf("submit") * WIDE });

const clamp = (value: number, last: number): number => Math.min(last, Math.max(0, value));

/** One step of the ring. `people`: how many are in the list; `chosen`: the one signing in. */
export function moveKeys(state: KeysState, direction: KeysDirection, people: number, chosen: number): KeysState {
  const step = direction === "up" || direction === "left" ? -1 : 1;
  if (state.person !== null) {
    if (direction === "right") return { ...state, person: null };
    return direction === "left" ? state : { ...state, person: clamp(state.person + step, people - 1) };
  }
  if (direction === "up" || direction === "down") return { ...state, row: clamp(state.row + step, WIDE_ROW) };
  const wide = state.row === WIDE_ROW;
  const from = wide ? wideAt(state.column) * WIDE : state.column;
  const to = from + step * (wide ? WIDE : 1);
  if (to < 0) return people > 1 ? { ...state, person: clamp(chosen, people - 1) } : state;
  return to > LAST_COLUMN ? state : { ...state, column: to };
}

/** The key under the ring, chosen: the state after it and what the host does, if anything. */
export function chooseKey(state: KeysState): { state: KeysState; edit: KeysEdit | null } {
  if (state.person !== null) return { state: KEYS_START, edit: { kind: "person", index: state.person } };
  if (state.row === WIDE_ROW) return chooseWide(state, WIDE_KEYS[wideAt(state.column)]);
  const text = keyRows(state)[state.row]?.[state.column];
  if (text === undefined) return { state, edit: null };
  // Shift is for one letter; a digit leaves it on.
  const spent = state.shift && text !== text.toLowerCase();
  return { state: spent ? { ...state, shift: false } : state, edit: { kind: "type", text } };
}

function chooseWide(state: KeysState, key: WideKey | undefined): { state: KeysState; edit: KeysEdit | null } {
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
