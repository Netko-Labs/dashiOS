/**
 * Whether this computer is a television's (docs/tv/design.md): the dashi-tv package says so with a file, as it does to
 * the login screen. The session runs the TV's shell then, and Dashi's apps show the views a remote works (decisions.md
 * D1716). `DASHI_TV=1` or `0` says otherwise, for a checkout.
 */

import { existsSync } from "node:fs";

export const TV_FILE = "/usr/share/dashi/tv";

export function isTelevision(env: Readonly<Record<string, string | undefined>> = process.env, exists: (path: string) => boolean = existsSync): boolean {
  const { DASHI_TV } = env;
  return DASHI_TV === "1" || (DASHI_TV !== "0" && exists(TV_FILE));
}
