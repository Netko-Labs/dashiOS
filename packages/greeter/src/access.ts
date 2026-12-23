/**
 * The login screen's Accessibility bead (LK-4, decisions.md D1164): nobody has signed in, so there are no settings
 * to change; what the bead turns on is the login screen's own, for as long as it shows: Text size grows its words
 * (@dashios/ui's text-size source), Increase contrast gives the field its 3:1 edge (the appearance source), Reduce
 * transparency makes the sheet solid, and Reduce motion makes the steps and the people change at once.
 */

import { type AccessChoices, DEFAULT_TEXT_SIZE, type GlassStyle, glassStyle, setAppearanceSource, setTextSizeSource } from "@dashios/ui";
import { Store } from "./store.ts";

export class LoginAccess extends Store<AccessChoices> {
  constructor() {
    super({ textSize: DEFAULT_TEXT_SIZE, increaseContrast: false, reduceTransparency: false, reduceMotion: false });
  }

  /** One change from the bead. */
  readonly change = (change: Partial<AccessChoices>): void => this.set({ ...this.get(), ...change });

  /** Make it what @dashios/ui reads for Text size and Increase contrast; the login screen is always dark. */
  connect(): this {
    setTextSizeSource({ subscribe: this.subscribe, textSize: () => this.get().textSize });
    setAppearanceSource({ subscribe: this.subscribe, isDark: () => true, increaseContrast: () => this.get().increaseContrast });
    return this;
  }

  /** How the compositor draws the login screen's glass: the lock's materials by night. Nobody else tells it (D1832). */
  readonly glass = (): GlassStyle => {
    const { reduceTransparency, increaseContrast } = this.get();
    return glassStyle({ dark: true, locked: true, tintGlass: true, batterySaver: false, lighterOnSaver: true, reduceTransparency, increaseContrast });
  };
}
