/**
 * What an applet's connection (connection.ts) is attached to on the shell's side, from its hello:
 * the launcher's commands and views, the power mode, its controls in Control Center, and what the
 * person takes back (withheld.ts). Each lets go alone (a permission taken back) or all at once
 * (the connection closed).
 */

import type { AppletCommands } from "../commands.ts";
import type { AppletControls } from "../controls.ts";
import type { ExtensionViews } from "../views.ts";

export class Attached {
  /** Its side of the launcher's commands, from a version 3 hello on. */
  commands: ReturnType<AppletCommands["attach"]> | null = null;
  /** Its commands' views, from a version 6 hello on (views.ts). */
  views: ReturnType<ExtensionViews["attach"]> | null = null;
  /** Stops telling it the power mode; set from a version 4 hello with `power.mode` on. */
  stopPower: (() => void) | null = null;
  /** Stops telling it the screens' modes; set from a version 7 hello with `hardware.displays` on. */
  stopScreens: (() => void) | null = null;
  /** Its controls in Control Center, from a version 5 hello with `controls` on. */
  controls: ReturnType<AppletControls["attach"]> | null = null;
  /** Stops following what was taken back in Settings (withheld.ts). */
  stopWithheld: (() => void) | null = null;

  /** One permission taken back: it no longer hears the power mode, its tiles leave Control Center, its commands the launcher. */
  drop(name: string): void {
    if (name === "power.mode") {
      this.stopPower?.();
      this.stopPower = null;
    } else if (name === "hardware.displays") {
      this.stopScreens?.();
      this.stopScreens = null;
    } else if (name === "controls") {
      this.controls?.detach();
      this.controls = null;
    } else if (name === "launcher.commands") {
      this.commands?.detach();
      this.commands = null;
      this.views?.detach();
      this.views = null;
    }
  }

  /** The connection closed. */
  detachAll(): void {
    for (const name of ["power.mode", "hardware.displays", "controls", "launcher.commands"]) this.drop(name);
    this.stopWithheld?.();
    this.stopWithheld = null;
  }
}
