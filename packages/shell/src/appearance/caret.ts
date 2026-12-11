/**
 * The caret's blink for GTK apps (Settings › Accessibility › Blink the caret;
 * settings.json `appearance.blinkCaret`, D1535): `org.gnome.desktop.interface`
 * `cursor-blink`, and the rhythm of Dashi's own (Phase, KB-9, D1530) in
 * `cursor-blink-time` (a whole blink, ms) and `cursor-blink-timeout` (when it
 * rests, s), only where the shell may change what apps read (apps.ts). The
 * portal serves the same keys to the apps that ask it (apps/portal/lib/settings.ts).
 * GTK blinks on and off; it has no fade.
 */

import { CARET_BLINK_TIME_MS, CARET_BLINK_TIMEOUT_S } from "../shared/appearance/index.ts";
import type { Run } from "../system/exec.ts";
import type { AppCommand, Gate } from "./apps.ts";

/** The keys GTK reads, as name and gsettings value. */
export function caretKeys(blink: boolean): readonly (readonly [string, string])[] {
  return [
    ["cursor-blink", String(blink)],
    ["cursor-blink-time", String(CARET_BLINK_TIME_MS)],
    ["cursor-blink-timeout", String(CARET_BLINK_TIMEOUT_S)],
  ];
}

/** The commands that tell GTK apps, for the tools present (`has`). */
export function caretCommands(blink: boolean, has: (program: string) => boolean): AppCommand[] {
  if (!has("gsettings")) return [];
  return caretKeys(blink).map(([key, value]) => ["gsettings", "set", "org.gnome.desktop.interface", key, value]);
}

export interface CaretDeps {
  /** Whether the shell may change what other apps read (apps.ts). */
  gate: Gate;
  has: (program: string) => boolean;
  run: Run;
}

/** Applies the choice, one change at a time; the same twice does nothing. */
export class CaretSync {
  private applied: boolean | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly deps: CaretDeps) {}

  apply(blink: boolean): Promise<void> {
    if (this.applied === blink || !this.deps.gate.on) return this.queue;
    this.applied = blink;
    this.queue = this.queue.then(async () => {
      for (const command of caretCommands(blink, this.deps.has)) {
        if ((await this.deps.run(command)) === null) console.error(`dashi-shell: ${command[0]} did not set apps' caret blink`);
      }
    });
    return this.queue;
  }
}
