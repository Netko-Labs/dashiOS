/** What the TV's login screen is given (login.tsx). It shows and asks; signing in, the home and power are the host's. */

import type { AccessChoices, AccessSwitch } from "../sign-in/access.tsx";
import type { Person } from "../sign-in/people.tsx";
import type { PowerAction } from "../sign-in/power.tsx";

export type TvTileKind = "light" | "plug" | "scene" | "climate" | "weather" | "door" | "lock" | "motion" | "sensor";

/** One thing at home: a light to turn on, a door to glance at. */
export interface TvTile {
  id: string;
  kind: TvTileKind;
  name: string;
  /** Its state in words ("On · 60 %", "Locked"). */
  words: string;
  /** On, open or unlocked: its disc is lit. */
  on: boolean;
  /** Choosing it does something: the ring stops only at those. */
  acts: boolean;
}

/** `asking`: for the password. `busy`: checking it, or starting. `wrong`: it was wrong. `failed`: Sign In starts over. */
export type TvPhase = "asking" | "busy" | "wrong" | "failed";

export interface TvLoginProps {
  /** The clock, formatted by the host ("Thursday, December 17", "9:41"). */
  day: string;
  time: string;
  /** The host draws Inter Display. */
  display: boolean;
  people: readonly Person[];
  /** Who is signing in. */
  chosen: string | null;
  onChoose: (key: string) => void;
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  placeholder: string;
  /** Hide what is typed (a password). */
  secure: boolean;
  hint: string;
  phase: TvPhase;
  home: { tiles: readonly TvTile[]; onAct: (id: string) => void };
  onPower: (what: PowerAction) => void;
  access: { choices: AccessChoices; onChange: (change: Partial<AccessChoices>) => void; switches: readonly AccessSwitch[] };
}
