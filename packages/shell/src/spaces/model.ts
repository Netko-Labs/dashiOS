import { isRecord } from "@dashios/schema";
import type { SpaceRow, SpacesState } from "./types.ts";
/**
 * Spaces as plain data: what the compositor says about them, and what the keys
 * mean. Pure, so every rule is tested without a compositor. Spaces are numbered from 0 here and
 * over IPC (comp/src/spaces/); people see "Desktop 1" and up.
 */

/** The most Desktops a row has: a screen's own, or the one every screen shares. */
export const MAX_SPACES = 16;

/** The compositor's limit, every screen's Spaces together (comp/src/wm/spaces.rs). */
export const MAX_ALL_SPACES = 64;

export const ONE_SPACE: SpacesState = { count: 1, current: 0 };

const isIndex = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

/** A row as the compositor says it, checked against `count`; null when it makes no sense. */
function parseRow(value: unknown, count: number): SpaceRow | null {
  if (!isRecord(value)) return null;
  const { screen, spaces, current } = value;
  if (screen !== null && typeof screen !== "string") return null;
  if (!Array.isArray(spaces) || spaces.length === 0 || !spaces.every((space) => isIndex(space) && space < count)) return null;
  const indices = spaces.filter(isIndex);
  if (!isIndex(current) || !indices.includes(current)) return null;
  return { screen, spaces: indices, current };
}

/** The `spaces` answer (or a `space` event), checked; null when it makes no sense. */
export function parseSpaces(value: unknown): SpacesState | null {
  if (!isRecord(value)) return null;
  const { count, current } = value;
  if (!isIndex(count) || !isIndex(current) || count < 1 || count > MAX_ALL_SPACES || current >= count) return null;
  if (!Array.isArray(value.rows)) return count > MAX_SPACES ? null : { count, current };
  const rows = value.rows.map((row) => parseRow(row, count));
  if (rows.some((row) => row === null)) return null;
  return { count, current, rows: rows.filter((row) => row !== null) };
}

/** The rows, one shared row when the compositor said none. */
export const rowsOf = (state: SpacesState): readonly SpaceRow[] =>
  state.rows ?? [{ screen: null, spaces: Array.from({ length: state.count }, (_, index) => index), current: state.current }];

/** Whether each screen has its own Desktops now. */
export const perScreen = (state: SpacesState): boolean => rowsOf(state).some((row) => row.screen !== null);

/** The row Space `space` is in. */
export const rowOf = (state: SpacesState, space: number): SpaceRow | null => rowsOf(state).find((row) => row.spaces.includes(space)) ?? null;

/** The row screen `screen` shows: its own, else the shared one, else the one showing `current`. */
export function rowOn(state: SpacesState, screen: string | undefined): SpaceRow {
  const rows = rowsOf(state);
  const fallback = rowOf(state, state.current) ?? rows[0];
  return (
    rows.find((row) => screen !== undefined && row.screen === screen) ??
    rows.find((row) => row.screen === null) ??
    fallback ?? { screen: null, spaces: [0], current: 0 }
  );
}

/** Whether Space `space` shows (on its screen, or every screen). */
export const showsSpace = (state: SpacesState, space: number): boolean => rowsOf(state).some((row) => row.current === space);

/** The Space that shows in Space `space`'s row. */
export const currentOf = (state: SpacesState, space: number): number => rowOf(state, space)?.current ?? state.current;

/** A row as if it were all the Spaces (`count`, `current`), for the keys and a swipe, which go within a row. */
export const rowState = (row: SpaceRow): SpacesState => ({ count: row.spaces.length, current: Math.max(0, row.spaces.indexOf(row.current)) });

/** What people call Space `index`. */
export const spaceLabel = (index: number): string => `Desktop ${index + 1}`;

/** The keymap's names for the Spaces keys (keymap.ts): ⌃← ⌃→ and ⌃1…⌃9. */
export type SpaceBinding = { kind: "left" } | { kind: "right" } | { kind: "jump"; index: number };

export function parseSpaceBinding(name: string): SpaceBinding | null {
  if (name === "space-left") return { kind: "left" };
  if (name === "space-right") return { kind: "right" };
  const jump = /^space-([1-9])$/.exec(name);
  return jump ? { kind: "jump", index: Number(jump[1]) - 1 } : null;
}

/** The Space a binding goes to, or null when there is none that way (no wrapping, as on a Mac). */
export function bindingTarget(binding: SpaceBinding, state: SpacesState): number | null {
  const target = binding.kind === "left" ? state.current - 1 : binding.kind === "right" ? state.current + 1 : binding.index;
  return target >= 0 && target < state.count && target !== state.current ? target : null;
}
