/**
 * What Keep Awake says, in one place, so the bar, its menu, Control Center
 * and the launcher say it the same way (the design's README, "Each state"):
 * the time left in the battery's words by the minute, the menu's state line,
 * the tile's line, the rows for how long, and the guards' one line each.
 * Pure.
 */

import { limitWords } from "./settings.ts";
import type { GuardKind, KeepAwakeSnapshot, KeepAwakeUntil, LidLimit, RunRef } from "./types.ts";

/** "1 h 24 min", "36 min", "1 min": what is left, counted up to the next minute so it reaches "1 min", never "0 min". */
export function leftWords(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}

/** The agents a run row names: one by its name, more as "the agents". */
export function runsWords(runs: readonly Pick<RunRef, "name">[]): string {
  const names = [...new Set(runs.map((run) => run.name))];
  return names.length === 1 ? (names[0] ?? "the agent") : "the agents";
}

/** "Claude Code finishes", "the agents finish": what a run row and the state line wait for. */
export function runsFinish(runs: readonly Pick<RunRef, "name">[]): string {
  const who = runsWords(runs);
  return who === "the agents" ? `${who} finish` : `${who} finishes`;
}

/** The apps holding it awake, for a line that must fit beside a switch: "Firefox", or "2 apps" (the menu names them). */
export function appsWords(names: readonly string[]): string | null {
  const unique = [...new Set(names)];
  if (unique.length === 0) return null;
  return unique.length === 1 ? (unique[0] ?? null) : `${unique.length} apps`;
}

/** The time it ends, when it waits for one. */
export const endsAt = (until: KeepAwakeUntil | null): number | null => (until?.kind === "time" ? until.at : null);

/** The menu's state line under "Keep Awake" (and the page's): what it does and until when. */
export function stateLine(snapshot: Pick<KeepAwakeSnapshot, "on" | "until" | "by">, now: number, apps: readonly string[]): string {
  if (!snapshot.on || !snapshot.until) {
    const holding = appsWords(apps);
    return holding ? `Off · ${holding} ${apps.length > 1 ? "keep" : "keeps"} it awake` : "Off · it sleeps as you set";
  }
  const until = snapshot.until;
  const agent = snapshot.by?.kind === "agent" ? snapshot.by.name : null;
  switch (until.kind) {
    case "off":
      return agent ? `On for ${agent} · until it turns it off` : "On until you turn it off";
    case "time":
      return agent ? `On for ${agent} · ${leftWords(until.at - now)} left` : `On · ${leftWords(until.at - now)} left`;
    case "runs":
      return `On until ${runsFinish(until.runs)}`;
    case "downloads":
      return until.ids.length > 1 ? "On until the downloads finish" : "On until the download finishes";
  }
}

/**
 * The tile's line (its detail), which says On or Off first (D1160: never "Awake" while it is off): "Off",
 * "Off · Firefox" (an app keeps the computer awake, Keep Awake itself off), "On", "On · 1 h 24 min".
 */
export function tileLine(snapshot: Pick<KeepAwakeSnapshot, "on" | "until">, now: number, apps: readonly string[]): string {
  if (!snapshot.on) {
    const holding = appsWords(apps);
    return holding ? `Off · ${holding}` : "Off";
  }
  return snapshot.until?.kind === "time" ? `On · ${leftWords(snapshot.until.at - now)}` : "On";
}

/** The bar's time beside the bean: only while it waits for a time. */
export function barTime(snapshot: Pick<KeepAwakeSnapshot, "on" | "until">, now: number): string | null {
  return snapshot.on && snapshot.until?.kind === "time" ? leftWords(snapshot.until.at - now) : null;
}

/** What a screen reader says for the bar's item. */
export function barLabel(snapshot: Pick<KeepAwakeSnapshot, "on" | "until" | "by" | "settings">, now: number): string {
  if (!snapshot.on) return "Keep Awake, off";
  const lid = snapshot.settings.lid ? ", with the lid closed too" : "";
  return `Keep Awake, ${stateLine(snapshot, now, []).replace(/^On/, "on")}${lid}`;
}

/** The lid row's line under its switch. */
export function lidLine(on: boolean, refused: boolean): string {
  if (refused) return "This computer doesn't allow it";
  return on ? "The screen locks; apps keep running" : "Closing the lid puts it to sleep";
}

/** The line under the lid row on battery while the switch is on: "On battery it sleeps after 2 h shut, or at 10 %". */
export function batteryLine(limit: LidLimit): string {
  if (limit === "none") return "On battery it sleeps at 10 %";
  return `On battery it sleeps after ${Number.parseInt(limit, 10)} h shut, or at 10 %`;
}

/** The one line each guard says, once. `shut`: the lid was shut with no monitor when it fired. */
export function guardLine(kind: GuardKind, shut: boolean, limit: LidLimit): string {
  switch (kind) {
    case "battery":
      return shut ? "Slept at 10 % battery, with the lid closed." : "Stopped at 10 % battery.";
    case "heat":
      return "Slept to cool down: it got hot with the lid closed.";
    case "limit":
      return `Slept after ${limitWords(limit)} shut, on battery.`;
  }
}

/**
 * Its page's status beside the disc (caffeine/control-center.png's "1 h 24 min left · Until 11:05 AM · the screen
 * stays on"): what it does in a few words, and until when. `timeOf` writes a time in the person's clock.
 */
export function statusWords(
  snapshot: Pick<KeepAwakeSnapshot, "on" | "until" | "by">,
  now: number,
  apps: readonly string[],
  timeOf: (at: number) => string,
): { title: string; line: string } {
  if (!snapshot.on || !snapshot.until) {
    const holding = appsWords(apps);
    return { title: "Off", line: holding ? `${holding} ${apps.length > 1 ? "keep" : "keeps"} it awake` : "Your computer sleeps as you set" };
  }
  const until = snapshot.until;
  const agent = snapshot.by?.kind === "agent" ? `For ${snapshot.by.name} · ` : "";
  const stays = "the screen stays on";
  switch (until.kind) {
    case "time":
      return { title: `${leftWords(until.at - now)} left`, line: `${agent}Until ${timeOf(until.at)} · ${stays}` };
    case "off":
      return { title: "On", line: agent ? `${agent}${stays}` : `Until you turn it off · ${stays}` };
    case "runs":
      return { title: "On", line: `${agent}Until ${runsFinish(until.runs)} · ${stays}` };
    case "downloads":
      return { title: "On", line: `${agent}Until the ${until.ids.length > 1 ? "downloads finish" : "download finishes"} · ${stays}` };
  }
}
