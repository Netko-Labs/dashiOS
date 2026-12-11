/**
 * Reduce Motion and the caret's blink in an app's own process (D1534). The
 * shell resolves both (Settings, and battery saver for Reduce Motion) and says
 * them in Control Center's file (shared/control-center/flags.ts), which every
 * app follows as it follows Dark Mode (apps/kit/appearance.ts). Here the
 * process's host registry (src/shared/metal/abilities.ts) follows that file, so each host the
 * process notes hears both as it speaks and on every change, and a host it
 * spawns starts with them (`shellHostOptions`).
 */

import { controlFlags, type FlagsStore } from "../../src/shared/control-center/index.ts";
import { type HostRegistry, hostAbilities } from "../../src/shared/metal/index.ts";

/** Keep `registry` (the process's) in step with the shell's word in `store`; returns the function that stops. */
export function followHostLook(store: FlagsStore = controlFlags(), registry: HostRegistry = hostAbilities): () => void {
  const apply = (): void => {
    const flags = store.getSnapshot();
    registry.setReduceMotion(flags.reduceMotion === true);
    registry.setCaretBlink(flags.steadyCaret !== true);
  };
  apply();
  return store.subscribe(apply);
}
