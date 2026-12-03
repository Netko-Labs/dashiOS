/**
 * The frost's SVG on disk, where the Metal host reads it (an `Image` takes a file; decisions.md D1254): in the
 * session's runtime folder (the person's own, gone at logout), named by its content and written once, so a lock that
 * shows the same frost again draws the file it has. A few small files a session at most: none is removed.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { WriteFrost } from "./colours.ts";

/** The session's writer: each markup once, under `dir`. */
export function frostWriter(dir: string = join(process.env.XDG_RUNTIME_DIR || tmpdir(), "dashi-lock")): WriteFrost {
  const written = new Map<string, string>();
  return async (markup) => {
    const name = `frost-${Bun.hash(markup).toString(16)}.svg`;
    const known = written.get(name);
    if (known) return known;
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const path = join(dir, name);
    await writeFile(path, markup, { mode: 0o600 });
    written.set(name, path);
    return path;
  };
}
