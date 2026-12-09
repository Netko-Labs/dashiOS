#!/usr/bin/env bun
/**
 * dashi-reload-shell: what `dashi-session reload-shell` runs. Loads the
 * installed shell into the running session without logging out
 * (src/session/reload.ts); apps, windows and the compositor stay.
 *
 * Exits 0 once the new shell has started, 1 when there is no session or it
 * did not start in time.
 */

import { reloadShell, systemReloadDeps } from "../src/session/reload.ts";

process.exit(await reloadShell(systemReloadDeps()));
