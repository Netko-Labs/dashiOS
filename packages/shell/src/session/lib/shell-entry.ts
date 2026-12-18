/** Which shell a session runs: the desktop's, or the TV's on a computer that is a television's (shared/machine/television.ts). */

import { existsSync } from "node:fs";
// Named, not the index: that would load what About reads at every session's start.
import { isTelevision } from "../../shared/machine/television.ts";

const DESKTOP = "src/main.tsx";
const TELEVISION = "src/television/main.tsx";

/** The shells' entry points, as `reload.ts` looks for the one that runs. */
export const SHELL_ENTRIES: readonly string[] = [DESKTOP, TELEVISION];

export function shellEntry(env: Readonly<Record<string, string | undefined>> = process.env, exists: (path: string) => boolean = existsSync): string {
  return isTelevision(env, exists) ? TELEVISION : DESKTOP;
}
