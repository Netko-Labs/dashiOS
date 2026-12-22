/**
 * Whether a monitor is attached, as Keep Awake's lid paths mean it: a screen
 * other than the laptop's own that shows the desktop (an output that is on
 * and isn't built in: eDP, LVDS, DSI). With the lid shut and one attached,
 * the desktop is there (display-config/'s docked rule) and nothing locks.
 * `DASHI_LID_PANEL` names outputs that stand for the laptop's own screen in
 * development (a VM's are all "Virtual-N"), comma-separated.
 */

import { isBuiltIn } from "@dashios/ui";

/** The outputs `DASHI_LID_PANEL` names. */
export function devPanels(value: string | undefined = process.env.DASHI_LID_PANEL): ReadonlySet<string> {
  return new Set(
    (value ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name !== ""),
  );
}

/** A screen other than the laptop's own is on. */
export function hasMonitor(outputs: readonly { name: string; enabled: boolean }[], panels: ReadonlySet<string> = new Set()): boolean {
  return outputs.some((output) => output.enabled && !isBuiltIn(output.name) && !panels.has(output.name));
}
