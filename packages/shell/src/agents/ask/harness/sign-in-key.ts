/**
 * What a harness's sign-in answer comes from, as one key: the program found
 * (its path, and its file's inode, modified time and size: an install or an
 * update) and its login's files (signing in or out). Asking runs the program
 * (`claude auth status`, `codex login status`: a Bun or Node start each), so
 * the answer is kept while the key is the same.
 */

import type { FoundHarness } from "./detect.ts";
import type { HarnessSpec } from "./spec.ts";
import { type FileIdentity, hostIdentity } from "./version.ts";

type Env = Readonly<Record<string, string | undefined>>;

/** The files `spec`'s sign-in answer is read from, besides the program. */
function loginFiles(spec: Pick<HarnessSpec, "signedIn">, home: string, env: Env): string[] {
  const check = spec.signedIn;
  return check.kind === "file" ? [check.path(home, env)] : (check.login?.(home, env) ?? []);
}

/** The key of `found`'s sign-in answer; null when the program's file can't be read (nothing is kept then). */
export function signInKey(
  spec: Pick<HarnessSpec, "signedIn">,
  found: Pick<FoundHarness, "path" | "program">,
  home: string,
  env: Env,
  identity: FileIdentity = hostIdentity,
): string | null {
  const program = identity(found.program);
  if (program === null) return null;
  const login = loginFiles(spec, home, env).map((path) => `${path}=${identity(path) ?? "none"}`);
  return [found.path, found.program, program, ...login].join("\n");
}
