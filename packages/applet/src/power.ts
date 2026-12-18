/**
 * Dashi's power mode on the applets channel (protocol 4, docs/applets.md
 * "Version 4: the power mode"): an applet with the `power.mode` permission
 * reads the person's choice (Automatic or a mode), what is in effect and
 * why, and asks for another choice. The mode stays Dashi's: the applet asks,
 * the shell's mode store decides and applies, exactly as for a pick in
 * Control Center or Settings.
 *
 *   shell → applet  {"type":"power","choice":"automatic","available":["low-power","balanced","performance"],
 *                    "mode":"performance","automatic":true,"why":"Automatic chose High Performance: plugged in","failed":false}
 *   applet → shell  {"type":"power","choice":"low-power"}
 *
 * The shell sends the state right after its welcome and again on every
 * change. `mode` and `why` are null until the power source is known;
 * `available` is empty on a machine without modes.
 */

import { bool, type Infer, int, literal, maybe, nullable, obj, optional, str } from "@dashi/shape";
import { isRefusal, type Refusal, record, refuse } from "@dashi/shape/kit";
import { type GraphicsInfo, graphicsInfo, type PanelInfo, panelInfo } from "./laptop.ts";

/** The protocol that brings it. */
export const POWER_PROTOCOL = 4;

export const POWER_MODES = ["low-power", "balanced", "performance"] as const;
export type PowerMode = (typeof POWER_MODES)[number];
export type PowerChoice = PowerMode | "automatic";

export const isPowerMode = (value: unknown): value is PowerMode => POWER_MODES.some((mode) => mode === value);
export const isPowerChoice = (value: unknown): value is PowerChoice => value === "automatic" || isPowerMode(value);

/** A partial update. No arbitrary settings paths or hardware values cross this channel. */
const mode = literal(...POWER_MODES);
const Plan = obj({
  automaticPlugged: optional(mode),
  automaticBattery: optional(mode),
  boostGames: optional(bool()),
  gameOverlay: optional(literal("off", "shown", "hidden")),
  gameOverlayPosition: optional(literal("top-left", "top-right", "bottom-left", "bottom-right")),
  gameFpsLimit: optional(int({ min: 0, max: 500 })),
  keyboardIdlePlugged: optional(int({ min: 0, max: 3600 })),
  keyboardIdleBattery: optional(int({ min: 0, max: 3600 })),
  recipeSet: optional(nullable(str({ pattern: /^[a-z][a-z0-9-]{0,31}$/ }))),
  chargeLimit: optional(int({ min: 20, max: 100 })),
  fullChargeOnce: optional(bool()),
  fullBy: optional(nullable(str({ pattern: /^([01]?\d|2[0-3]):[0-5]\d$/ }))),
  fullByDays: optional(literal("weekdays", "daily")),
});
export type PowerPlan = Infer<typeof Plan>;

/** What the shell says about the power mode. */
export interface PowerState {
  /** The person's choice: Automatic, or a mode they picked. */
  choice: PowerChoice;
  /** The modes this machine has, in order; empty without any. */
  available: PowerMode[];
  /** The mode in effect; null until the power source is known. */
  mode: PowerMode | null;
  /** Automatic is choosing now (no pick, no key press holding a mode). */
  automatic: boolean;
  /** What is in effect and why, one line, as Settings shows it ("Automatic chose High Performance: plugged in"). */
  why: string | null;
  /** The last switch didn't go through everywhere. */
  failed: boolean;
  /** Present when both power.mode and hardware.power are available on a shell with plan support. */
  plan?: PowerPlan;
  column?: "plugged" | "battery";
  /** Null until the current recipe settles, then a new number after each successful write. */
  recipeRevision?: number | null;
  graphics?: GraphicsInfo;
  panel?: PanelInfo;
}

/** Characters in `why`. */
const WHY_LIMIT = 200;

/** An applet's ask: `{"type":"power","choice"}`. */
export function parsePowerAsk(raw: Record<string, unknown>): { type: "power"; choice: PowerChoice; plan?: PowerPlan } | Refusal {
  const fields = record(raw, "power", ["type", "choice", "plan"]);
  if (isRefusal(fields)) return fields;
  if (!isPowerChoice(fields.choice)) return refuse(`power: choice must be "automatic", ${POWER_MODES.map((mode) => `"${mode}"`).join(", ")}`);
  if (fields.plan === undefined) return { type: "power", choice: fields.choice };
  const plan = maybe(Plan, fields.plan);
  if (!plan || Object.keys(plan).length === 0) return refuse("power: invalid plan");
  return { type: "power", choice: fields.choice, plan };
}

/** The shell's state (the applet's side); null for anything it can't read, so a newer shell's fields are skipped, not trusted. */
export function parsePowerState(fields: Record<string, unknown>): PowerState | null {
  const { choice, available, mode, automatic, why, failed } = fields;
  if (!isPowerChoice(choice) || !Array.isArray(available) || !available.every(isPowerMode)) return null;
  if (mode !== null && !isPowerMode(mode)) return null;
  if (typeof automatic !== "boolean" || typeof failed !== "boolean") return null;
  if (why !== null && (typeof why !== "string" || why.length > WHY_LIMIT)) return null;
  const state: PowerState = { choice, available: POWER_MODES.filter((each) => available.includes(each)), mode, automatic, why, failed };
  const plan = maybe(Plan, fields.plan);
  if (plan) state.plan = plan;
  if (fields.column === "plugged" || fields.column === "battery") state.column = fields.column;
  const graphics = graphicsInfo(fields.graphics);
  if (graphics) state.graphics = graphics;
  const panel = panelInfo(fields.panel);
  if (panel) state.panel = panel;
  const revision = fields.recipeRevision;
  if (revision === null || (typeof revision === "number" && Number.isSafeInteger(revision) && revision > 0)) state.recipeRevision = revision;
  return state;
}
