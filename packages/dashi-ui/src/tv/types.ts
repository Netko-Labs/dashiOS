/** What the TV's screens are given (home.tsx, login.tsx, prompt.tsx). They show and ask; what is done is the host's. */

import type { ReactNode } from "react";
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

/** An app on the home. */
export interface TvApp {
  id: string;
  name: string;
  running: boolean;
  /** Chosen, and its window isn't there yet. */
  opening?: boolean;
  /** Its icon, `size` points a side. */
  icon: (size: number) => ReactNode;
}

/** What plays, or did last. */
export interface TvPlaying {
  title: string;
  /** Who by, or the app that plays it. */
  by: string;
  playing: boolean;
  /** Its cover, an absolute path. */
  art?: string | undefined;
}
export type TvPlayerAct = "previous" | "playPause" | "next";
export type TvHomeButton = "settings" | "restart" | "shutdown";

/** A line of the TV's settings. */
export interface TvSetting {
  id: string;
  name: string;
  /** What it is now ("On", "10 minutes"). */
  words: string;
  /** Left and Right change it; false: it only tells. */
  acts: boolean;
  /** It asks something first (a PIN): there is no value before or after. */
  asks?: boolean;
}

export interface TvHomeProps {
  /** The surface, in its own points: the home is laid out 960 × 540 on it, whatever they are. */
  size: { width: number; height: number };
  textSize: number;
  /** Goes up when the home is asked for while it is up: it comes back from its rest. */
  called: number;
  day: string;
  time: string;
  display: boolean;
  person: { name: string; picture?: string | undefined };
  /** "Good evening, Alex". */
  greeting: string;
  /** The wallpaper, an absolute path: windows may lie under this screen. */
  print: string | null;
  home: { tiles: readonly TvTile[]; onAct: (id: string) => void };
  playing: TvPlaying | null;
  onPlayer: (act: TvPlayerAct) => void;
  apps: readonly TvApp[];
  onApp: (id: string) => void;
  /** Close an app that runs. */
  onCloseApp: (id: string) => void;
  settings: readonly TvSetting[];
  /** The setting's next value (1) or the one before (-1). */
  onSetting: (id: string, step: 1 | -1) => void;
  onPower: (what: Exclude<TvHomeButton, "settings">) => void;
}

/** Someone who can sign in. */
export interface TvPerson extends Person {
  /** They have a PIN, and it would let them in. */
  pin?: boolean;
}

/** What is being typed. */
export type TvAnswer = "pin" | "password";

/** `asking`: for the PIN or the password. `busy`: checking it, or starting. `wrong`: it was wrong. `failed`: Sign In starts over. */
export type TvPhase = "asking" | "busy" | "wrong" | "failed";

export interface TvLoginProps {
  /** The surface, in its own points; none: it is 540 points tall already (the login screen's, which is scaled so). */
  size?: { width: number; height: number };
  /** The clock, formatted by the host ("Thursday, December 17", "9:41"). */
  day: string;
  time: string;
  /** The host draws Inter Display. */
  display: boolean;
  people: readonly TvPerson[];
  /** Who is signing in. */
  chosen: string | null;
  onChoose: (key: string) => void;
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  /** What the password is called. */
  placeholder: string;
  /** Hide what is typed (a password). */
  secure: boolean;
  /** What signing in is called here ("Sign In", "Unlock"). */
  submit: string;
  /** The line under what is typed. */
  hint: (by: TvAnswer) => string;
  phase: TvPhase;
  home: { tiles: readonly TvTile[]; onAct: (id: string) => void };
  onPower: (what: PowerAction) => void;
  access: { choices: AccessChoices; onChange: (change: Partial<AccessChoices>) => void; switches: readonly AccessSwitch[] };
}

export interface TvPromptProps {
  size: { width: number; height: number };
  textSize: number;
  /** The wallpaper, an absolute path. */
  print: string | null;
  question: string;
  /** Under it: who is asked. */
  about: string;
  /** What would answer; with both, the PIN is asked for first. */
  ways: { pin: boolean; password: boolean };
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  placeholder: string;
  secure: boolean;
  hint: (by: TvAnswer) => string;
  error: boolean;
  /** Being checked: the keys wait. */
  busy: boolean;
}
