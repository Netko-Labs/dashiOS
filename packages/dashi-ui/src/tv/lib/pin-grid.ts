/** A PIN's keys for a remote: twelve in three columns, and under them the way to the password. Pure; pin-keys.tsx draws them. */

import { PIN_LENGTH } from "../../pin-pad.tsx";
import type { Direction, Edit } from "./types.ts";

export type PinKey = `${number}` | "erase" | "submit" | "password";
const COLUMNS = 3;
export const PIN_KEYS: readonly PinKey[] = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "erase", "0", "submit"];
export const PIN_ROWS: readonly (readonly PinKey[])[] = [0, 1, 2, 3].map((row) => PIN_KEYS.slice(row * COLUMNS, (row + 1) * COLUMNS));

/** The ring in the middle: no digit is more than two steps away. */
export const PIN_START: PinKey = "5";

/** One step of the ring; it stops at the edges. `password`: the way to it is there. */
export function movePin(at: PinKey, direction: Direction, password: boolean): PinKey {
  if (at === "password") return direction === "up" ? "0" : at;
  const index = PIN_KEYS.indexOf(at);
  const column = index % COLUMNS;
  if (direction === "left") return column > 0 ? (PIN_KEYS[index - 1] ?? at) : at;
  if (direction === "right") return column < COLUMNS - 1 ? (PIN_KEYS[index + 1] ?? at) : at;
  if (direction === "up") return PIN_KEYS[index - COLUMNS] ?? at;
  return PIN_KEYS[index + COLUMNS] ?? (password ? "password" : at);
}

/** What a key does to the `typed` digits there are, if anything. */
export function choosePin(key: Exclude<PinKey, "password">, typed: number): Edit | null {
  if (key === "erase") return { kind: "erase" };
  if (key === "submit") return typed >= PIN_LENGTH.shortest ? { kind: "submit" } : null;
  return typed < PIN_LENGTH.longest ? { kind: "type", text: key } : null;
}
