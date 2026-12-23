/** The login screen's public types: who can sign in, what a card says, and what the greeter gives the screen. */

import type { WindowKeyInfo } from "@mirinjs/metal";
import type { ReactNode } from "react";
import type { RistrettoName } from "../theme/index.ts";
import type { AccessChoices, AccessSwitch } from "./access.tsx";
import type { PowerAction } from "./power.tsx";

export interface Person {
  /** Stable for the list: the login name. */
  key: string;
  name: string;
  picture?: string | undefined;
  /** Which colour is theirs behind their initials (`faceGround`): a number that stays theirs. */
  colour?: number;
}

/** What one card says; the words and the glyph are the host's. */
export interface LoginCard {
  key: string;
  label: string;
  /** The glyph's `<svg>`, painted in its colour's Dark tone. */
  glyph: string;
  colour: RistrettoName;
  figure: string;
  line: string;
  /** The card as one sentence, for a screen reader. */
  spoken: string;
}

export type LoginStep = "rest" | "sign-in";

export interface LoginScreenProps {
  step: LoginStep;
  /** The clock, formatted by the host ("Tuesday, December 1", "9:41"). */
  day: string;
  time: string;
  /** The host draws Inter Display and its light weights. */
  display: boolean;
  /** At rest, under the clock. */
  cards: readonly LoginCard[];
  /** Everyone who can sign in, and who is. */
  people: readonly Person[];
  chosen: string | null;
  onChoose: (key: string) => void;
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  /** Hide what is typed (a password); default true. */
  secure?: boolean;
  checking?: boolean;
  /** The line under the field; `error` paints it in red's ink. */
  hint: string;
  error?: boolean;
  /** Under the line: the session to start. */
  below?: ReactNode;
  /** A press at rest: on to who and the password. */
  onWake: () => void;
  onBack: () => void;
  /** Every key while the field is empty or isn't there: what wakes it, what is typed first, ← and →. */
  onKey: (key: WindowKeyInfo) => void;
  onPower?: (what: PowerAction) => void;
  /** Accessibility's bead (D1164): what it holds now, a change to it, and the switches that act here; the host decides what a change does. */
  access?: { choices: AccessChoices; onChange: (change: Partial<AccessChoices>) => void; switches?: readonly AccessSwitch[] };
  /** Reduce Transparency: the sheet solid (LK-12). */
  solid?: boolean;
  /** Reduce Motion: the steps and the row change at once. */
  still?: boolean;
}

export interface LoginBackdropProps {
  /** The screen that asks is at its second step. */
  frosted: boolean;
  solid?: boolean;
  onWake: () => void;
  testID?: string;
}
