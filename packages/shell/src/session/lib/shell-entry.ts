/**
 * Which shell a session runs: the desktop's, or the TV's on a computer the dashi-tv package made one (it says so with a
 * file, as it does to the login screen). `DASHI_TV=1` or `0` says otherwise, for a checkout.
 */

import { existsSync } from "node:fs";

export const TV_FILE = "/usr/share/dashi/tv";
const DESKTOP = "src/main.tsx";
const TELEVISION = "src/television/main.tsx";

/** The shells' entry points, as `reload.ts` looks for the one that runs. */
export const SHELL_ENTRIES: readonly string[] = [DESKTOP, TELEVISION];

export function shellEntry(env: Readonly<Record<string, string | undefined>> = process.env, exists: (path: string) => boolean = existsSync): string {
  const { DASHI_TV } = env;
  const television = DASHI_TV === "1" || (DASHI_TV !== "0" && exists(TV_FILE));
  return television ? TELEVISION : DESKTOP;
}
