/**
 * A provider's key kept in a file of the person's (decisions.md D1764): for a TV, which signs in with a PIN or by
 * itself, so the vault stays locked and its token items can't be read. The file is the person's alone (a folder of
 * 0700, the file 0600); one that others may read is refused, not used. It is read in the shell, for one request, and
 * the key goes in that request's headers and nowhere else: never logged, never in an error, never shown, never in an
 * agent's sandbox (whose home is empty).
 */

import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

/** Fireworks' key, under the person's home. */
export const FIREWORKS_KEY_FILE = ".config/dashi/keys/fireworks";

/** Why a key file gave no key: none there, readable by others, or not a key. */
export type KeyRefusal = "missing" | "open" | "bad";

export type KeyRead = { key: string } | { refused: KeyRefusal };

/** A key is printable ASCII without spaces, so no line break can add a header of its own. */
const KEY = /^[\x21-\x7e]{8,512}$/;

/** The file's key, or why there is none. Its contents never appear in what this returns when it refuses. */
export async function readKeyFile(path: string): Promise<KeyRead> {
  let mode: number;
  try {
    mode = (await stat(path)).mode;
  } catch {
    return { refused: "missing" };
  }
  if ((mode & 0o077) !== 0) return { refused: "open" };
  let text: string;
  try {
    text = (await readFile(path, "utf8")).trim();
  } catch {
    return { refused: "missing" };
  }
  return KEY.test(text) ? { key: text } : { refused: "bad" };
}

/** Where Fireworks' key is for the person whose home `env` names; null without a home. */
export const fireworksKeyPath = (env: Readonly<Record<string, string | undefined>> = process.env): string | null =>
  env.HOME ? join(env.HOME, FIREWORKS_KEY_FILE) : null;

/** Fireworks' key for the person, or why there is none. */
export const fireworksKey = async (env: Readonly<Record<string, string | undefined>> = process.env): Promise<KeyRead> => {
  const path = fireworksKeyPath(env);
  return path ? readKeyFile(path) : { refused: "missing" };
};
