/**
 * The login screen's Accessibility bead (LK-4, decisions.md D1164): nobody has signed in, so there are no settings
 * to change; what the bead turns on is the login screen's own, for as long as it shows: Text size grows its words
 * (@dashi/ui's text-size source), Increase contrast gives the field its 3:1 edge (the appearance source), and Reduce
 * transparency makes the sheet solid. Reduce motion has nothing to reduce here, so the bead leaves it out.
 */

import { type AccessChoices, type AccessSwitch, DEFAULT_TEXT_SIZE, setAppearanceSource, setTextSizeSource } from "@dashi/ui";
import { useSyncExternalStore } from "react";

/** The switches that act on the login screen. */
export const LOGIN_SWITCHES: readonly AccessSwitch[] = ["increaseContrast", "reduceTransparency"];

export class LoginAccess {
  private choices: AccessChoices;
  private readonly listeners = new Set<() => void>();

  constructor(textSize: number = DEFAULT_TEXT_SIZE) {
    this.choices = { textSize, increaseContrast: false, reduceTransparency: false, reduceMotion: false };
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly get = (): AccessChoices => this.choices;

  /** One change from the bead. */
  readonly change = (change: Partial<AccessChoices>): void => {
    this.choices = { ...this.choices, ...change };
    for (const listener of this.listeners) listener();
  };

  /** Make it what @dashi/ui reads for Text size and Increase contrast; the login screen is always dark. */
  connect(): this {
    setTextSizeSource({ subscribe: this.subscribe, textSize: () => this.choices.textSize });
    setAppearanceSource({ subscribe: this.subscribe, isDark: () => true, increaseContrast: () => this.choices.increaseContrast });
    return this;
  }
}

/** The bead's choices now; repaints the caller when they change. */
export function useLoginAccess(access: LoginAccess): AccessChoices {
  return useSyncExternalStore(access.subscribe, access.get);
}
