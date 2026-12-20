/**
 * The TV's settings as a place and what a key does there (docs/tv/design.md, "Settings"). Pure; home-scenes.ts runs it
 * inside the home's own steps.
 *
 * Two columns: the sections, then the lines of the one chosen. Up and Down go along the column the ring is in. In the
 * sections Right (or Center) goes into one that has lines, Back leaves the settings. In the lines Left and Right change
 * the line, Center changes it as Right does, Back goes back to the sections; Left on a line with no value to step back
 * to (one that opens, asks or only tells) goes back to the sections too.
 */

import type { TvSetting } from "../types.ts";
import type { TvKey } from "./types.ts";

export interface SettingsAt {
  section: number;
  line: number;
  /** The ring is in the lines; else in the sections. */
  inLines: boolean;
}

/** What a key did: where the ring is now (null: the settings are left), and the line to change, which way. */
export interface SettingsKey {
  at: SettingsAt | null;
  change?: { section: number; line: number; step: 1 | -1 };
}

export type SettingsShape = readonly { lines: readonly Pick<TvSetting, "acts" | "asks" | "opens">[] }[];

export const SETTINGS_START: SettingsAt = { section: 0, line: 0, inLines: false };

const clamp = (value: number, count: number): number => Math.max(0, Math.min(count - 1, value));

/** The place as it can be drawn: sections and lines come and go (a network out of range). */
export function settingsSettled(at: SettingsAt, sections: SettingsShape): SettingsAt {
  const section = clamp(at.section, sections.length);
  const lines = sections[section]?.lines.length ?? 0;
  return lines === 0 ? { section, line: 0, inLines: false } : { section, line: clamp(at.line, lines), inLines: at.inLines };
}

export function settingsKey(from: SettingsAt, key: TvKey, sections: SettingsShape): SettingsKey {
  const at = settingsSettled(from, sections);
  if ((key.kind === "choose" || key.kind === "back") && key.held) return { at };
  return at.inLines ? linesKey(at, key, sections) : sectionsKey(at, key, sections);
}

function sectionsKey(at: SettingsAt, key: TvKey, sections: SettingsShape): SettingsKey {
  const into = (): SettingsKey => ((sections[at.section]?.lines.length ?? 0) > 0 ? { at: { ...at, line: 0, inLines: true } } : { at });
  if (key.kind === "back") return { at: null };
  if (key.kind === "choose") return into();
  if (key.kind !== "move") return { at };
  if (key.direction === "right") return into();
  if (key.direction === "left") return { at };
  return { at: { section: clamp(at.section + (key.direction === "up" ? -1 : 1), sections.length), line: 0, inLines: false } };
}

function linesKey(at: SettingsAt, key: TvKey, sections: SettingsShape): SettingsKey {
  const lines = sections[at.section]?.lines ?? [];
  const line = lines[at.line];
  const out: SettingsKey = { at: { ...at, inLines: false } };
  const change = (step: 1 | -1): SettingsKey => (line?.acts ? { at, change: { section: at.section, line: at.line, step } } : { at });
  if (key.kind === "back") return out;
  if (key.kind === "choose") return change(1);
  if (key.kind !== "move") return { at };
  if (key.direction === "up" || key.direction === "down") return { at: { ...at, line: clamp(at.line + (key.direction === "up" ? -1 : 1), lines.length) } };
  if (key.direction === "right") return change(1);
  // Left steps a value back; with none to step back to, it is the way out.
  return line?.acts && !line.opens && !line.asks ? change(-1) : out;
}
