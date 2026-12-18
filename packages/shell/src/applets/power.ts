/**
 * Dashi's power mode for applets (protocol 4, docs/applets.md "Version 4:
 * the power mode"). An applet with `power.mode` in its manifest hears the
 * mode store's state (power/modes/store.ts) after the welcome and on every
 * change, and may ask for Automatic or a mode. The ask is a pick, the same
 * call Control Center and Settings make (`choose`): the store saves it,
 * works out the mode, and applies its recipe. The applet never sets the
 * mode itself.
 *
 * The laptop (and its mode store) starts after the applets do, so main.tsx
 * makes an `AppletPower` first and connects the store to it once it exists.
 */

import type { Manifest, PowerChoice, PowerPlan, PowerState } from "@dashi/applet";
import { MODE_LABEL, type ModeChoice, type ModeSnapshot } from "../power/index.ts";
import type { SettingsStore } from "../settings-app/store.ts";
import { LaptopActions } from "./lib/laptop.ts";
import { TAKEN_BACK } from "./lib/withheld.ts";

/** What applets reach of the mode store: its snapshot, its changes, and a pick. */
export interface ModeSource {
  getSnapshot(): ModeSnapshot;
  subscribe(listener: () => void): () => void;
  choose(choice: ModeChoice): void;
  hasRecipeSet?(name: string): boolean;
}

/** The store's snapshot as the wire carries it. */
export function powerState(snapshot: ModeSnapshot): PowerState {
  const { effective } = snapshot;
  return {
    choice: snapshot.choice,
    available: [...snapshot.available],
    mode: effective?.mode ?? null,
    automatic: effective?.automatic ?? false,
    why: effective?.why ?? null,
    failed: snapshot.failed,
  };
}

/** Whether a manifest asks for Dashi's power mode. */
export const mayChoosePower = (manifest: Manifest | null | undefined): boolean =>
  manifest?.permissions.some((permission) => permission.kind === "power-mode") ?? false;

/** Why a choice can't be made now, or null when it can. */
export function refusePowerChoice(state: PowerState | null, choice: PowerChoice): string | null {
  if (!state || state.available.length === 0) return "power: this machine has no power modes";
  if (choice !== "automatic" && !state.available.includes(choice)) return `power: this machine has no ${MODE_LABEL[choice]} mode`;
  return null;
}

/** The applets' end of the mode store, connected when the laptop has started. */
export class AppletPower {
  readonly laptop = new LaptopActions();
  private source: ModeSource | null = null;
  private settings: SettingsStore | null = null;
  private stopSettings: (() => void) | null = null;
  private stopSource: (() => void) | null = null;
  private readonly listeners = new Set<() => void>();

  /** The mode store (or none); everyone listening hears its state. */
  connect(source: ModeSource | null, settings: SettingsStore | null = null, controls: Parameters<LaptopActions["connect"]>[0] = null): void {
    this.laptop.connect(controls, () => this.tell());
    this.stopSettings?.();
    this.settings = settings;
    this.stopSettings = settings?.subscribe(() => this.tell()) ?? null;
    this.stopSource?.();
    this.source = source;
    this.stopSource = source?.subscribe(() => this.tell()) ?? null;
    this.tell();
  }

  /** What the store says now; null before it is connected. */
  state(includePlan = false, lighting = false, tuning = false): PowerState | null {
    if (!this.source) return null;
    const snapshot = this.source.getSnapshot();
    const state = powerState(snapshot);
    if (includePlan && this.settings) {
      const p = this.settings.getSnapshot().data.power;
      state.plan = {
        automaticPlugged: p.automaticPlugged ?? "performance",
        automaticBattery: p.automaticBattery ?? "balanced",
        boostGames: p.boostGames ?? false,
        gameOverlay: p.gameOverlay ?? "off",
        gameOverlayPosition: p.gameOverlayPosition ?? "top-left",
        gameFpsLimit: p.gameFpsLimit ?? 0,
        ...(lighting ? { keyboardIdlePlugged: p.keyboardIdlePlugged ?? 0, keyboardIdleBattery: p.keyboardIdleBattery ?? 0 } : {}),
        recipeSet: p.recipeSet ?? null,
        ...(p.chargeLimit !== undefined ? { chargeLimit: p.chargeLimit } : {}),
        fullChargeOnce: p.fullChargeOnce ?? false,
        fullBy: p.fullBy ?? null,
        fullByDays: p.fullByDays ?? "weekdays",
      };
      const graphics = tuning ? this.laptop.info() : null;
      if (graphics) state.graphics = graphics;
      const panel = tuning ? this.laptop.panel() : null;
      if (panel) state.panel = panel;
      if (snapshot.recipeRevision !== undefined) state.recipeRevision = snapshot.recipeRevision;
      if (snapshot.effective) state.column = snapshot.effective.column;
    }
    return state;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** An applet's ask, as a pick in Control Center; the reason when it can't be made. */
  choose(choice: PowerChoice, plan?: PowerPlan): string | null {
    const refused = refusePowerChoice(this.state(), choice);
    if (refused !== null) return refused;
    if (plan) {
      if (!this.settings || !this.source) return "power: plans are unavailable";
      if (plan.recipeSet && !this.source.hasRecipeSet?.(plan.recipeSet)) return "power: unknown recipe set";
      for (const mode of [plan.automaticPlugged, plan.automaticBattery]) {
        if (mode && !this.source.getSnapshot().available.includes(mode)) return "power: unavailable mode";
      }
      const { fullBy, recipeSet, ...fields } = plan;
      this.settings.patch("power", {
        ...fields,
        ...(fullBy !== undefined ? { fullBy: fullBy ?? undefined } : {}),
        ...(recipeSet !== undefined ? { recipeSet: recipeSet ?? undefined } : {}),
        mode: choice === "automatic" ? undefined : choice,
      });
      return this.settings.getSnapshot().error;
    }
    this.source?.choose(choice);
    return null;
  }

  private tell(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

/**
 * One connection's side: the state sent once on attach, and again whenever
 * it changes. The store publishes a pick in two steps (the choice, then what
 * it puts in effect); changes in one turn are sent once, as they end up.
 */
export function attachPower(
  power: AppletPower,
  send: (state: PowerState) => void,
  includePlan: () => boolean = () => false,
  lighting: () => boolean = () => false,
  tuning: () => boolean = () => false,
): () => void {
  let last = "";
  let waiting = false;
  let stopped = false;
  const tell = (): void => {
    const state = power.state(includePlan(), lighting(), tuning());
    if (!state || stopped) return;
    const line = JSON.stringify(state);
    if (line === last) return;
    last = line;
    send(state);
  };
  const stop = power.subscribe(() => {
    if (waiting) return;
    waiting = true;
    queueMicrotask(() => {
      waiting = false;
      tell();
    });
  });
  tell();
  return () => {
    stopped = true;
    stop();
  };
}

export function askPower(
  power: AppletPower | undefined,
  message: { choice: PowerChoice; plan?: PowerPlan },
  access: { manifest: Manifest | null | undefined; taken: boolean; power: boolean; lighting: boolean; refuse: (error: string) => void },
): void {
  const { choice, plan } = message;
  if (!mayChoosePower(access.manifest)) return access.refuse("power: add “power.mode” to applet.json’s permissions");
  if (access.taken) return access.refuse(`power: ${TAKEN_BACK}`);
  if (!power) return access.refuse("power: this machine has no power modes");
  if (plan && !access.power) return access.refuse("power: a plan also requires hardware.power");
  if ((plan?.keyboardIdleBattery !== undefined || plan?.keyboardIdlePlugged !== undefined) && !access.lighting)
    return access.refuse("Keyboard timeouts require hardware.lighting");
  const problem = power.choose(choice, plan);
  if (problem !== null) access.refuse(problem);
}
