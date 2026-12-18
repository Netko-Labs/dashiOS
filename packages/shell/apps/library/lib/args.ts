/** Library's command line: `[--host <path>] [a film, as a path or a file:// URI]`. */

import { normalizePath, parseFileUri } from "../../../src/shared/files/index.ts";

export interface Args {
  host?: string;
  /** The film to play at once. */
  path?: string;
}

export function parseArgs(argv: readonly string[]): Args {
  let host: string | undefined;
  let path: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === "--host") host = argv[++i];
    else if (!arg.startsWith("--") && path === undefined) path = (arg.startsWith("file://") ? parseFileUri(arg) : normalizePath(arg)) ?? undefined;
  }
  return { ...(host ? { host } : {}), ...(path ? { path } : {}) };
}
