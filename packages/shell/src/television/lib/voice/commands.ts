/**
 * What Dashi does by itself with what was said to a TV (docs/tv/design.md, "Voice"; decisions.md D1735): open an app,
 * play a film by name, pause and go on, go home, search the web or open a site in Toasti, the volume, the time, the
 * date and today's calendar. Read by rule, in English only for now; anything else is for an agent (`agent`), which the
 * TV's voice says it can't do yet. Pure: the words and the names this TV has in, what to do out.
 */

import { THINKING_SOUNDS, withoutPolite } from "../../../shared/spoken/index.ts";
import { bestNamed } from "./names.ts";

export type MediaWord = "media-pause" | "media-play";
export type VolumeWord = "volume-up" | "volume-down" | "volume-mute";

export type TvCommand<App, Film> =
  | { kind: "open"; app: App }
  | { kind: "play"; film: Film }
  | { kind: "media"; key: MediaWord }
  | { kind: "home" }
  | { kind: "web"; url: string; words: string; search: boolean }
  | { kind: "volume"; key: VolumeWord }
  | { kind: "time" }
  | { kind: "date" }
  | { kind: "today" }
  /** Not one of these: what was said, for an agent. */
  | { kind: "agent"; text: string }
  /** Nothing but sounds and polite words. */
  | { kind: "nothing" };

/** The names a command may mean. */
export interface Known<App, Film> {
  apps: readonly App[];
  appName: (app: App) => string;
  films: readonly Film[];
  filmName: (film: Film) => string;
}

/** Where a search goes: the launcher's own "Search the Web" (launcher/quicklink-list.ts). */
export const SEARCH_URL = "https://duckduckgo.com/?q=";

/** Asked of the person and still the same wish: "can you open Library", "I want to play Cloud Ferry". */
const ASKING = /^(?:(?:can|could|would|will) you |i (?:want|would like|wanna) to |i'd like to |let's |lets |go ahead and |just |now )+/;
const AFTER = /(?: (?:for me|now|right now|please|thanks|thank you))+$/;

const TIME = /^(?:what time is it|what's the time|whats the time|what is the time|the time|time|what time is it now|tell me the time)$/;
const DATE =
  /^(?:what's the date|whats the date|what is the date|what's the date today|what is the date today|what day is it|what day is it today|what's today's date|whats todays date|what is today's date|today's date|the date|date)$/;
const TODAY =
  /^(?:what's|whats|what is|anything) (?:on|going on|happening|up|planned)(?: for)? today$|^what (?:do i have|have i got|is on my calendar|'s on my calendar|s on my calendar)(?: for)? today$|^(?:what's|whats|what is) (?:on )?my (?:calendar|schedule|agenda|day)(?: today| like)?$|^(?:my )?(?:calendar|schedule|agenda) (?:for )?today$|^today$/;
const HOME = /^(?:go |take me |back |go back |head )?(?:home|to the home screen|to home|home screen)$|^show (?:me )?the home(?: screen)?$/;
const PAUSE = /^(?:pause|stop|hold on|pause (?:it|this|that|the (?:film|movie|video|show|music|song))|stop (?:it|this|the (?:film|movie|video|music)))$/;
const RESUME =
  /^(?:resume|play|continue|unpause|keep playing|go on|carry on|play it|resume (?:it|playing|the (?:film|movie|video|show|music))|continue (?:it|playing|watching|the (?:film|movie|video|show))|play (?:it|the (?:film|movie|video|music)) again)$/;
const LOUDER =
  /^(?:volume up|louder|turn (?:it|the volume|the sound) up|turn up (?:the )?(?:volume|sound)|raise the volume|increase (?:the )?volume|make it louder)$/;
const QUIETER =
  /^(?:volume down|quieter|softer|turn (?:it|the volume|the sound) down|turn down (?:the )?(?:volume|sound)|lower the volume|decrease (?:the )?volume|make it quieter)$/;
const MUTE = /^(?:mute|unmute|mute (?:it|the (?:sound|tv|volume))|unmute (?:it|the (?:sound|tv|volume))|turn (?:the )?sound (?:off|on))$/;
const SEARCH = /^(?:search(?: the web| online| the internet| google)?(?: for)?|look up|google|find(?: me)? (?:a website|websites?) (?:about|for))\s+(.+)$/;
const OPEN = /^(open|launch|start|show(?: me)?|go to|switch to|run|bring up|take me to)\s+(?:the |my )?(.+?)(?: app| application| website| site| page)?$/;
/** Only these name a site by one word ("open youtube"): "show me the weather" is an agent's. */
const SITE_VERBS: ReadonlySet<string> = new Set(["open", "go to", "take me to"]);
const PLAY = /^(?:play|watch|put on|start playing|start watching)\s+(?:the (?:film|movie) )?(.+)$/;

/** What was said, made plain: sounds, polite words and asking words gone. */
export function plainWish(heard: string): string {
  const words = withoutPolite(heard)
    .split(" ")
    .filter((word) => !THINKING_SOUNDS.has(word))
    .join(" ");
  return withoutPolite(words.replace(ASKING, "").replace(AFTER, "")).replace(ASKING, "");
}

/** A site named as words: "netflix dot com", "example.org", or after "open" one word ("youtube": youtube.com). */
function siteOf(target: string, verb: string): string | null {
  const host = target.replace(/ dot /g, ".").replace(/\s+/g, "");
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host)) return `https://${host}`;
  return SITE_VERBS.has(verb) && /^[a-z0-9-]{2,30}$/.test(target) ? `https://${target}.com` : null;
}

function rule(wish: string): TvCommand<never, never> | null {
  if (TIME.test(wish)) return { kind: "time" };
  if (DATE.test(wish)) return { kind: "date" };
  if (TODAY.test(wish)) return { kind: "today" };
  if (HOME.test(wish)) return { kind: "home" };
  if (PAUSE.test(wish)) return { kind: "media", key: "media-pause" };
  if (RESUME.test(wish)) return { kind: "media", key: "media-play" };
  if (LOUDER.test(wish)) return { kind: "volume", key: "volume-up" };
  if (QUIETER.test(wish)) return { kind: "volume", key: "volume-down" };
  if (MUTE.test(wish)) return { kind: "volume", key: "volume-mute" };
  const search = SEARCH.exec(wish)?.[1];
  if (search) return { kind: "web", url: `${SEARCH_URL}${encodeURIComponent(search)}`, words: search, search: true };
  return null;
}

/** What `heard` asks of this TV. */
export function matchCommand<App, Film>(heard: string, known: Known<App, Film>): TvCommand<App, Film> {
  const wish = plainWish(heard);
  if (wish === "") return { kind: "nothing" };
  const ruled = rule(wish);
  if (ruled) return ruled;
  const played = PLAY.exec(wish)?.[1];
  if (played) {
    const film = bestNamed(played, known.films, known.filmName);
    if (film) return { kind: "play", film };
  }
  const [, verb = "", opened] = OPEN.exec(wish) ?? [];
  if (opened) {
    const app = bestNamed(opened, known.apps, known.appName);
    if (app) return { kind: "open", app };
    const site = siteOf(opened, verb);
    if (site) return { kind: "web", url: site, words: opened, search: false };
  }
  return { kind: "agent", text: heard.trim() };
}
