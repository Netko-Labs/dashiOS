/**
 * Carrying out what was said to a TV (commands.ts; decisions.md D1735), and the words the band says of it. Apps open
 * the way the home opens them; a film plays in Library, given on its command line; a search or a site opens in Toasti;
 * the playing keys and the volume are the remote's own. Anything else is for an agent (`agent`: Claude Code through
 * Dashi's assistant, agent/start.ts, D1753); without one, "I can't do that yet".
 */

import type { Entry } from "../../../shared/app-entries/index.ts";
import type { Calendar } from "../../../shared/calendar/index.ts";
import type { Film } from "../../../shared/films/index.ts";
import type { ClockPrefs } from "../../../shared/time/index.ts";
import { dateAnswer, timeAnswer, todayAnswer } from "./answers.ts";
import { matchCommand, type TvCommand } from "./commands.ts";
import type { Outcome } from "./types.ts";

/** The apps a film and the web open in. */
export const LIBRARY = "dev.dashi.library";
export const TOASTI = "dev.netko.toasti";

export interface ActNeeds {
  /** The apps the home lists. */
  apps: () => readonly Entry[];
  films: () => Promise<readonly Film[]>;
  /** An installed app by its id, listed or not. */
  installed: (id: string) => Entry | undefined;
  /** Opens an app as the home does; `args` after its command (a film, an address), started afresh with them. */
  open: (entry: Entry, args?: readonly string[]) => void;
  home: () => void;
  /** The remote's own keys: "media-pause", "volume-up", … (system/keys.ts); false when nothing took it. */
  key: (name: string) => Promise<boolean>;
  calendars: () => readonly Calendar[];
  now: () => Date;
  prefs: () => ClockPrefs;
  /** What an agent makes of a wish none of these is, telling `progress` what it does; without it, Dashi can't do that yet. */
  agent?: (text: string, progress: (note: string) => void) => Promise<Outcome>;
}

export const CANT_YET: Outcome = { kind: "missed", why: "I can’t do that yet.", hint: "Try “open Library”, “play” and a film, or “what’s on today”" };

const KEYS_SAID: Readonly<Record<string, string>> = {
  "media-pause": "Paused",
  "media-play": "Playing",
  "volume-up": "Louder",
  "volume-down": "Quieter",
  "volume-mute": "Mute switched",
};

async function web(needs: ActNeeds, command: Extract<TvCommand<Entry, Film>, { kind: "web" }>): Promise<Outcome> {
  const toasti = needs.installed(TOASTI);
  if (!toasti) return { kind: "missed", why: "Toasti isn’t on this TV, so the web can’t open." };
  needs.open(toasti, [command.url]);
  return { kind: "done", outcome: command.search ? `Searching for “${command.words}”` : `Opening ${command.url.replace(/^https:\/\//, "")}`, app: toasti.id };
}

async function carryOut(needs: ActNeeds, command: TvCommand<Entry, Film>, progress: (note: string) => void): Promise<Outcome> {
  switch (command.kind) {
    case "open":
      needs.open(command.app);
      return { kind: "done", outcome: `Opening ${command.app.name}`, app: command.app.id };
    case "play": {
      const library = needs.installed(LIBRARY);
      if (!library) return { kind: "missed", why: "Library isn’t on this TV, so films can’t play." };
      needs.open(library, [command.film.path]);
      return { kind: "done", outcome: `Playing ${command.film.name}`, app: library.id };
    }
    case "media":
    case "volume":
      if (await needs.key(command.key)) return { kind: "done", outcome: KEYS_SAID[command.key] ?? "Done" };
      return { kind: "missed", why: command.kind === "media" ? "Nothing is playing." : "The sound can’t be changed here." };
    case "home":
      needs.home();
      return { kind: "done", outcome: "Home" };
    case "web":
      return web(needs, command);
    case "time":
      return timeAnswer(needs.now(), needs.prefs());
    case "date":
      return dateAnswer(needs.now(), needs.prefs());
    case "today":
      return todayAnswer(needs.calendars(), needs.now(), needs.prefs());
    case "agent":
      return needs.agent ? needs.agent(command.text, progress) : CANT_YET;
    case "nothing":
      return { kind: "missed" };
  }
}

/** What was heard, worked out and done. */
export function tvActor(needs: ActNeeds): (heard: string, progress?: (note: string) => void) => Promise<Outcome> {
  return async (heard, progress = () => {}) => {
    const films = await needs.films().catch((): readonly Film[] => []);
    const known = { apps: needs.apps(), appName: (app: Entry) => app.name, films, filmName: (film: Film) => film.name };
    return carryOut(needs, matchCommand(heard, known), progress);
  };
}
