/**
 * What the lock shows now (LK-6, LK-9, LK-10, LK-7; decisions.md D989, D990): the person's cards from the
 * widgets' sources (a card with nothing to say left out, a card the live thing repeats stepping out), and the
 * live things in words. A call and an update have no source in Dashi yet, so they never show. Pure: the sources
 * come in as data (widgets/lock.tsx `LockSources`).
 */

import type { RistrettoName } from "@dashios/ui";
import type { GlyphName } from "../../shared/inks/index.ts";
import type { LockSources } from "../../widgets/index.ts";
import type { LockWidget } from "../settings.ts";
import { agentCard, batteryCard, type CardWords, eventCard, nextEvent, noteCard, timerCard, timeText } from "./cards.ts";
import { type LiveKind, type LiveThing, yields } from "./live.ts";

/** A timer this close to its end, or past it, is due (LK-6's "ended or under a minute"). */
const DUE_MS = 60_000;

/** Everything live now, unordered (live.ts picks). */
export function liveThings(sources: LockSources): LiveThing[] {
  const things: LiveThing[] = sources.asks.map((ask) => ({ key: ask.key, kind: "needs" as const, since: ask.since }));
  for (const run of sources.runs) things.push({ key: `run:${run.id}`, kind: run.asking ? "needs" : "agent", since: run.started });
  for (const timer of sources.timers)
    if (timer.endsAt !== null) things.push({ key: `timer:${timer.id}`, kind: timer.left <= DUE_MS ? "timer-due" : "timer", since: timer.since });
  if (sources.playing?.playing) things.push({ key: "music", kind: "music", since: sources.playing.since });
  return things;
}

export type LiveAct = { kind: "playPause" } | { kind: "next" } | { kind: "pause"; id: string } | { kind: "resume"; id: string };

export interface LiveWords {
  thing: LiveThing;
  title: string;
  line: string;
  glyph: GlyphName;
  colour: RistrettoName;
  /** How far (0 to 1): an agent's steps. */
  progress: number | null;
  /** An agent that needs you: ringed in attention's pink. */
  needs: boolean;
  /** The song's sleeve (a file:// address), or none. */
  art: string | null;
  /** Music that plays: the dot beside its title. */
  playing: boolean;
  buttons: readonly { glyph: GlyphName; label: string; act: LiveAct }[];
  spoken: string;
}

const minutesSince = (since: number, now: number): number => Math.max(0, Math.round((now - since) / 60_000));

/** The live thing in words; `details` shows a timer's name. */
export function liveWords(thing: LiveThing, sources: LockSources, now: number, hour24: boolean, details: boolean): LiveWords {
  const base = { thing, progress: null, needs: false, art: null, playing: false, buttons: [] };
  const run = sources.runs.find((each) => `run:${each.id}` === thing.key);
  if (thing.kind === "needs") {
    const who = run?.harnessName || "Dashi";
    return {
      ...base,
      title: `${who} needs you`,
      line: "Unlock to see what it asks",
      glyph: "spark",
      colour: "mauve",
      needs: true,
      spoken: `${who} needs you. Unlock to see what it asks.`,
    };
  }
  if (thing.kind === "agent" && run) {
    const about = Math.max(run.steps, run.about ?? run.steps + 1);
    const line = `Step ${run.steps} of ${about} · ${minutesSince(run.started, now)} min`;
    return {
      ...base,
      title: `${run.harnessName || "Dashi"} is working`,
      line,
      glyph: "spark",
      colour: "mauve",
      progress: about > 0 ? run.steps / about : null,
      spoken: `${run.harnessName} is working, ${line}.`,
    };
  }
  const timer = sources.timers.find((each) => `timer:${each.id}` === thing.key);
  if (timer) return timerWords(thing, timer, hour24, details);
  return musicWords(thing, sources);
}

function timerWords(thing: LiveThing, timer: LockSources["timers"][number], hour24: boolean, details: boolean): LiveWords {
  const seconds = Math.ceil(timer.left / 1000);
  const left = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const line = timer.left <= 0 ? "Done" : timer.endsAt === null ? `${left} left · paused` : `${left} left · ends ${timeText(timer.endsAt, hour24)}`;
  const running = timer.endsAt !== null && timer.left > 0;
  const act: LiveAct = running ? { kind: "pause", id: timer.id } : { kind: "resume", id: timer.id };
  const title = details ? timer.label : "Timer";
  return {
    thing,
    title,
    line,
    glyph: "timer",
    colour: "sky",
    progress: null,
    needs: false,
    art: null,
    playing: false,
    buttons: timer.left > 0 ? [{ glyph: running ? "pause" : "play", label: running ? "Pause" : "Resume", act }] : [],
    spoken: `${title}, ${line}.`,
  };
}

function musicWords(thing: LiveThing, sources: LockSources): LiveWords {
  const song = sources.playing;
  const title = song?.title || "Music";
  const line = [song?.artist, song?.player].filter(Boolean).join(" · ");
  const art = song?.art.startsWith("file://") ? decodeURIComponent(song.art.slice("file://".length)) : null;
  return {
    thing,
    title,
    line,
    glyph: "music",
    colour: "pink",
    progress: null,
    needs: false,
    art,
    playing: song?.playing === true,
    buttons: [
      { glyph: song?.playing ? "pause" : "play", label: song?.playing ? "Pause" : "Play", act: { kind: "playPause" } },
      { glyph: "next", label: "Next", act: { kind: "next" } },
    ],
    spoken: `Playing ${title}${song?.artist ? ` by ${song.artist}` : ""}.`,
  };
}

/** The person's cards in order, each with something to say, the one the live thing repeats left out. */
export function cardsFor(
  widgets: readonly LockWidget[],
  sources: LockSources,
  now: number,
  hour24: boolean,
  details: boolean,
  live: LiveKind | null,
): CardWords[] {
  const out = yields(live);
  const running = sources.timers.find((timer) => timer.endsAt !== null) ?? sources.timers[0] ?? null;
  const run = sources.runs[0] ?? null;
  const card = (kind: LockWidget): CardWords | null => {
    if (kind === out) return null;
    if (kind === "calendar") return eventCard(nextEvent(sources.occurrences, now), now, hour24, details);
    if (kind === "battery") return batteryCard(sources.battery);
    if (kind === "timer") return timerCard(running, hour24, details);
    if (kind === "agents") return agentCard(run, now);
    if (kind === "notes") return noteCard(sources.note, hour24, details);
    return null;
  };
  return widgets.flatMap((kind) => card(kind) ?? []);
}
