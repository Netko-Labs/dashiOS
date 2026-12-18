/** What the TV's screens are given (home.tsx, login.tsx, prompt.tsx, and an app's page.tsx and grid.tsx). They show and ask; what is done is the host's. */

import type { ReactNode } from "react";
import type { Day } from "../month-math.ts";
import type { AccessChoices, AccessSwitch } from "../sign-in/access.tsx";
import type { Person } from "../sign-in/people.tsx";
import type { PowerAction } from "../sign-in/power.tsx";
import type { TvKey } from "./lib/types.ts";
import type { TypingState } from "./lib/typing.ts";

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

/** A tile of an app's grid: a picture `size` points square (an icon, a photo), and its name under it. */
export interface TvGridTile {
  id: string;
  name: string;
  picture: (size: number) => ReactNode;
  /**
   * The name as it is drawn under the picture: broken into at most `lines` lines of `room` ems each, by whoever knows
   * where such a name breaks (a file's keeps its extension). Without it the name wraps as words do.
   */
  fit?: (room: number, lines: number) => string;
  /** Drawn half there: a hidden file. */
  faint?: boolean;
}

export interface TvGridProps {
  tiles: readonly TvGridTile[];
  /** The one with the ring; null while the ring is elsewhere. */
  at: number | null;
  onPress: (index: number) => void;
}

/** A button of a page or a question, by its words. */
export interface TvChoice {
  id: string;
  words: string;
}

/** One thing on a page of its own (an app in Packages): its picture and what it is, what can be done with it, then the rest. */
export interface TvDetailProps {
  picture: (size: number) => ReactNode;
  /** What it is, in a line or two. */
  summary: string;
  /** Under it: who made it. */
  byline: string;
  /** How it stands, or what is being done to it ("Installed for you", "Installing 42%"). */
  status?: string | undefined;
  /** How far along that is, 0 to 1, or null when nobody knows; without it no bar is drawn. */
  progress?: number | null | undefined;
  buttons: readonly TvChoice[];
  /** The button with the ring. */
  at: number;
  onPress: (index: number) => void;
  /** A few things about it, side by side ("Version", "3.0.21"). */
  facts: readonly { label: string; value: string }[];
  /** What is said about it at length; what doesn't fit is cut. */
  body: readonly string[];
}

/** A question a page asks before it goes ahead, or something it has to say, in place of what it showed. */
export interface TvQuestionProps {
  question: string;
  lines: readonly string[];
  buttons: readonly TvChoice[];
  at: number;
  onPress: (index: number) => void;
}

/** A month on a page (Calendar): its weeks, the ring on a day, and beside them what the app says about that day. */
export interface TvMonthProps {
  year: number;
  /** 0 to 11. */
  month: number;
  /** Today, on an ink disc. */
  today?: Day;
  /** The day with the ring; null while the ring is elsewhere. */
  chosen: Day | null;
  /** 0 is Sunday, 1 Monday: the region's. */
  firstWeekday?: number;
  /** The region's locale, for the weekdays' letters and a day's spoken name. */
  locale?: string;
  /** Days with something on them (`dayKey`s), a dot under each. */
  marked?: ReadonlySet<string>;
  /** A pointer on a day. */
  onPress: (day: Day) => void;
  /** Beside the month: the chosen day's list. */
  children?: ReactNode;
}

/** A row of a list: its name over a line about it, after a bar in its own colour (an event after its calendar's). */
export interface TvListRow {
  id: string;
  name: string;
  about: string;
  /** The bar's colour; none without it. */
  mark?: string;
}

export interface TvListProps {
  /** Over the rows: what they are of. */
  heading?: string;
  rows: readonly TvListRow[];
  /** The row with the ring; null for a list that is only read. */
  at: number | null;
  /** What it says with no rows, a line each. */
  empty?: readonly string[];
  /** A list that is only read keeps its last line for the rows that don't fit: what it says of them ("3 more"). */
  more?: (count: number) => string;
  onPress: (index: number) => void;
}

/** Words typed with the remote on a page: what is typed, over the keys. */
export interface TvTypingProps {
  state: TypingState;
  /** What the field says while nothing is typed. */
  placeholder: string;
  /** What the last key says ("Search"). */
  submit: string;
  /** A pointer on a key. */
  onPress: (row: number, column: number) => void;
}

export interface TvPageProps {
  title: string;
  /** Under the title: where in the app this is (a folder's path). */
  where: string;
  time: string;
  /** The bottom line: what the remote's buttons do here. */
  hint: string;
  /** At that line's end: where the ring is among what there is ("3 of 24"). */
  count?: string;
  onKey: (key: TvKey) => void;
  children?: ReactNode;
}

/** A tile a picture fills (an album's cover, a photo): its name, read out and drawn under it in a named grid with `note` ("12 photos"). */
export interface TvPictureTile {
  id: string;
  name: string;
  note?: string;
  /** What fills the tile, `width` by `height` points with corners of `radius`: a picture cropped to it, or what stands for one. */
  picture: (size: { width: number; height: number; radius: number }) => ReactNode;
  /** How far through it one got, 0 to 1 (a film begun): a bar along the tile's foot. None without it. */
  progress?: number;
}

export interface TvPicturesProps {
  tiles: readonly TvPictureTile[];
  /** Each tile's name and note under it, two rows showing; without, the pictures alone, three rows. */
  named?: boolean;
  /** The one with the ring; null while the ring is elsewhere. */
  at: number | null;
  onPress: (index: number) => void;
}

/** One picture on the whole screen. */
export interface TvPictureProps {
  /** The picture's file, one Metal draws as it is; null while there is none to draw yet. `ahead`: the one after it, drawn unseen. */
  source: string | null;
  ahead?: string | null;
  /** At the picture's foot while `lineShown`: its name, a line about it, what the buttons do, where it is among the rest. */
  line: { name: string; about: string; hint: string; count: string };
  lineShown: boolean;
  /** In the picture's place: why there is none to see. */
  note?: string | null;
  onKey: (key: TvKey) => void;
}

/** A row of the list over a film: a subtitle or sound track, or something to do. */
export interface TvFilmRow {
  id: string;
  name: string;
  /** Over the row: what the rows from here on are ("Subtitles"). */
  heading?: string;
  /** It is the one in use: a mark before its name. */
  chosen?: boolean;
}

export interface TvFilmMenu {
  rows: readonly TvFilmRow[];
  /** The row with the ring. */
  at: number;
}

/** A film on the whole screen. */
export interface TvFilmProps {
  /** The socket the film's frames come on (an `Embed`'s, docs/play.md); null while there are none to show. */
  socket: string | null;
  /**
   * At the film's foot while `lineShown`: its name, how it stands ("Paused"), what the buttons do, its times
   * ("12:04 · −1:18:22"), and how far through it is, 0 to 1 (null while nobody knows; no bar without it).
   */
  line: { name: string; about: string; hint: string; times: string; progress?: number | null };
  lineShown: boolean;
  /** Over the film's right: what to choose from. */
  menu?: TvFilmMenu | null;
  /** In the film's place: why there is none to see, with what the buttons do (`line.hint`) under it. */
  note?: string | null;
  onKey: (key: TvKey) => void;
}
