/**
 * "For how long", as rows (the menu, Control Center's page): an hour, two,
 * until turned off, and, only while one runs, until an agent's run or a
 * download finishes. The one it waits for is ticked; off, the same rows turn
 * it on. Pure: the menu and the page draw what this says, and pressing a row
 * turns Keep Awake on until what the row's `until` makes now.
 */

import type { KeepAwakeSnapshot, KeepAwakeUntil, RunRef } from "./types.ts";
import { runsFinish } from "./words.ts";

export type ChoiceKey = "hour" | "two-hours" | "until-off" | "runs" | "downloads";

export interface LengthChoice {
  key: ChoiceKey;
  label: string;
  /** At the row's right: "until 11:05 AM", "lisbon", "2.1 GB left". */
  detail: string | null;
  checked: boolean;
  /** What pressing it waits for, from `now`. */
  until(now: number): KeepAwakeUntil;
}

/** "2.1 GB left", "640 MB left"; null when nothing says how much. */
export function bytesLeft(bytes: number | null): string | null {
  if (bytes === null) return null;
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB left`;
  if (bytes >= 1e6) return `${Math.max(1, Math.round(bytes / 1e6))} MB left`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB left`;
}

/** The row the waiting is for now, if any. */
function chosen(snapshot: Pick<KeepAwakeSnapshot, "on" | "until">): ChoiceKey | null {
  const until = snapshot.until;
  if (!snapshot.on || !until) return null;
  if (until.kind === "off") return "until-off";
  if (until.kind === "time") return until.length === "minutes" ? null : until.length;
  return until.kind;
}

/** The runs the runs row is for: those it waits for, else those in sight. */
function runsOf(snapshot: Pick<KeepAwakeSnapshot, "until" | "runs">): readonly RunRef[] {
  return snapshot.until?.kind === "runs" ? snapshot.until.runs : snapshot.runs;
}

export function lengthChoices(snapshot: Pick<KeepAwakeSnapshot, "on" | "until" | "runs" | "downloads">, timeOf: (at: number) => string): LengthChoice[] {
  const pick = chosen(snapshot);
  const at = snapshot.until?.kind === "time" ? snapshot.until.at : null;
  const timed = (key: "hour" | "two-hours", label: string, ms: number): LengthChoice => ({
    key,
    label,
    detail: pick === key && at !== null ? `until ${timeOf(at)}` : null,
    checked: pick === key,
    until: (now) => ({ kind: "time", at: now + ms, length: key }),
  });
  const rows: LengthChoice[] = [
    timed("hour", "For 1 hour", 3_600_000),
    timed("two-hours", "For 2 hours", 7_200_000),
    { key: "until-off", label: "Until I turn it off", detail: null, checked: pick === "until-off", until: () => ({ kind: "off" }) },
  ];
  const runs = runsOf(snapshot);
  if (runs.length > 0) {
    const where = runs.length === 1 ? (runs[0]?.where ?? null) : null;
    rows.push({ key: "runs", label: `Until ${runsFinish(runs)}`, detail: where, checked: pick === "runs", until: () => ({ kind: "runs", runs }) });
  }
  const ids = snapshot.until?.kind === "downloads" ? snapshot.until.ids : snapshot.downloads.map((download) => download.id);
  if (ids.length > 0) {
    const going = snapshot.downloads.filter((download) => ids.includes(download.id));
    const left = going.some((download) => download.left === null) ? null : going.reduce((sum, download) => sum + (download.left ?? 0), 0);
    rows.push({
      key: "downloads",
      label: ids.length > 1 ? "Until the downloads finish" : "Until the download finishes",
      detail: going.length > 0 ? bytesLeft(left) : null,
      checked: pick === "downloads",
      until: () => ({ kind: "downloads", ids }),
    });
  }
  return rows;
}
