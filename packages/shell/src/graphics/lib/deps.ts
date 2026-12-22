/** The controller's sources for graphics policy, device use and notifications. */

import type { Later } from "../../display-config/steady.ts";
import type { GraphicsChoice } from "../../power/modes/settings.ts";
import type { ProcessFds } from "../../shared/processes/index.ts";
import type { CardPower, GraphicsCard } from "../card.ts";
import type { GraphicsBackend } from "../cardwire.ts";
import type { GraphicsNotice } from "./notice.ts";

export interface GraphicsDeps {
  card: GraphicsCard | null;
  backend: GraphicsBackend | null;
  choice(): GraphicsChoice;
  saveChoice(choice: GraphicsChoice): void;
  /** The app with a window for this pid, if any. */
  appOf?(pid: number): string | null;
  /** Says once that switching waits for apps: their names, and how to quit them. */
  sayWaiting?(names: readonly string[], quit: () => void, keepHybrid: () => void): void;
  /** Says a switch Dashi made on its own, in the same place as the waiting notice (it replaces it). */
  sayChanged?(notice: GraphicsNotice): void;
  /** Takes the waiting notice down: the wait ended without a switch. */
  withdrawWaiting?(): void;
  /** The built-in screen's rate for this power source, when Automatic moves it with the cable ("60 Hz"); else null. */
  rate?(plugged: boolean): string | null;
  /** The shell's reader runs this off the UI thread. */
  processes(nodes: readonly string[]): ProcessFds[] | Promise<ProcessFds[]>;
  /** Recheck a fresh holder's identity and descriptor before asking it to quit. */
  signal?(holder: ProcessFds): void;
  /** For tests. */
  screens?(): string[] | null;
  power?(): CardPower;
  cardWatts?(): number | null;
  now?(): number;
  later?: Later;
}
