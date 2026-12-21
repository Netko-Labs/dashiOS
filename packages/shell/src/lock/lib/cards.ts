/**
 * What each of the lock's widgets says (LK-9, LK-10, LK-7; decisions.md D989): a card along the foot is a label
 * in capitals beside its glyph in its colour, one figure and one line; the weather beside the clock is its
 * sky, the temperature, the conditions and the place, high and low. Details are hidden while locked unless the
 * person shows them: the next event is "Busy · in 49 min" (not its title or place), a timer "Timer", a note
 * "A note". An agent shows who, that it works, how far and how long, and never its words. A card with nothing
 * to say is not drawn. Pure: the sources come in as data.
 */

import type { RistrettoName } from "@dashios/ui";
import { instantOf, type Occurrence } from "../../shared/calendar/index.ts";
import type { GlyphName } from "../../shared/inks/index.ts";
import { spanWords } from "../../shared/time/index.ts";
import type { Battery } from "../../system/index.ts";
import type { LockWidget } from "../settings.ts";

export interface CardWords {
  kind: LockWidget;
  label: string;
  glyph: GlyphName;
  colour: RistrettoName;
  figure: string;
  line: string;
  /** The card as one sentence, for a screen reader. */
  spoken: string;
}

/** "9:41", "21:41": the time as the clock writes it. */
export function timeText(at: number, hour24: boolean): string {
  const date = new Date(at);
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hour24 ? String(date.getHours()).padStart(2, "0") : String(date.getHours() % 12 || 12)}:${minutes}`;
}

const MINUTE = 60_000;
const DAY_MS = 24 * 60 * MINUTE;

/** How soon, in words: "now", "in 49 min", "in 3 h", "tomorrow". */
export function soon(at: number, now: number): string {
  const minutes = Math.round((at - now) / MINUTE);
  if (minutes <= 0) return "now";
  if (minutes < 90) return `in ${minutes} min`;
  const sameDay = new Date(at).toDateString() === new Date(now).toDateString();
  if (sameDay) return `in ${Math.round(minutes / 60)} h`;
  return at - now < 2 * DAY_MS ? "tomorrow" : `in ${Math.round(minutes / (60 * 24))} days`;
}

/** The next event that hasn't started a minute ago, not all day. */
export function nextEvent(occurrences: readonly Occurrence[], now: number): Occurrence | null {
  return occurrences.find((each) => !each.event.allDay && instantOf(each.start).getTime() + MINUTE > now) ?? null;
}

/** Up next: its time, and "Busy · in 49 min" (with details, its title, and where). */
export function eventCard(next: Occurrence | null, now: number, hour24: boolean, details: boolean): CardWords | null {
  const at = next ? instantOf(next.start).getTime() : Number.NaN;
  if (!next || !Number.isFinite(at)) return null;
  const title = next.event.title.trim() || "Event";
  const what = details ? [title, next.event.location.trim()].filter(Boolean).join(" · ") : "Busy";
  const line = `${what} · ${soon(at, now)}`;
  return {
    kind: "calendar",
    label: "Up next",
    glyph: "cal",
    colour: "red",
    figure: timeText(at, hour24),
    line,
    spoken: `Up next at ${timeText(at, hour24)}: ${line}.`,
  };
}

/** "2 h 10 min", "2 h", "45 min" (one format: `spanWords`). */
const hoursAndMinutes = (minutes: number): string => spanWords(minutes);

/** The batteries: this computer's, then the first device that says its own ("Headphones 62%"), else how it charges. */
export function batteryCard(battery: Battery | null, devices: readonly { name: string; battery: number }[] = []): CardWords | null {
  if (!battery) return null;
  const device = devices[0];
  const state =
    battery.state === "charging"
      ? "Charging"
      : battery.state === "full"
        ? "Charged"
        : battery.state === "plugged"
          ? "Plugged in"
          : battery.minutesLeft === undefined
            ? "On battery"
            : `${hoursAndMinutes(battery.minutesLeft)} left`;
  const line = device ? `${device.name} ${device.battery}%` : state;
  return {
    kind: "battery",
    label: "Battery",
    glyph: "laptop",
    colour: "green",
    figure: `${battery.percent}%`,
    line,
    spoken: `Battery ${battery.percent}%, ${line}.`,
  };
}

/** A timer counting: what is left, and when it ends ("Timer" unless details show its name). */
export function timerCard(timer: { label: string; left: number; endsAt: number | null } | null, hour24: boolean, details: boolean): CardWords | null {
  if (!timer) return null;
  const seconds = Math.ceil(timer.left / 1000);
  const figure = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const name = details ? timer.label : "Timer";
  const line = timer.endsAt === null ? `${name} · paused` : `${name} · ends ${timeText(timer.endsAt, hour24)}`;
  return { kind: "timer", label: "Timer", glyph: "timer", colour: "sky", figure, line, spoken: `${name}, ${figure} left.` };
}

/** An agent at work: who, how far, how long; never its words (LK-7). */
export function agentCard(
  run: { harnessName: string; steps: number; about: number | null; started: number; asking: boolean } | null,
  now: number,
): CardWords | null {
  if (!run) return null;
  const who = run.harnessName || "Dashi";
  const minutes = Math.max(0, Math.round((now - run.started) / MINUTE));
  if (run.asking)
    return {
      kind: "agents",
      label: who,
      glyph: "spark",
      colour: "mauve",
      figure: "Needs you",
      line: "Unlock to see what it asks",
      spoken: `${who} needs you. Unlock to see what it asks.`,
    };
  const about = Math.max(run.steps, run.about ?? run.steps + 1);
  const figure = `${run.steps} of ${about}`;
  return {
    kind: "agents",
    label: who,
    glyph: "spark",
    colour: "mauve",
    figure,
    line: `Working · ${minutes} min`,
    spoken: `${who} is working, step ${figure}, ${minutes} minutes.`,
  };
}

/** The latest note: "A note" (with details, its first line), and when it was edited. */
export function noteCard(note: { title: string; modified: number } | null, hour24: boolean, details: boolean): CardWords | null {
  if (!note) return null;
  const figure = details ? note.title.trim() || "A note" : "A note";
  const line = `Edited ${timeText(note.modified, hour24)}`;
  return { kind: "notes", label: "Note", glyph: "note", colour: "yellow", figure, line, spoken: `${figure}, ${line.toLowerCase()}.` };
}

/** The weather beside the clock: shown as it is, details or not. */
export interface WeatherWords {
  glyph: GlyphName;
  temperature: string;
  conditions: string;
  range: string;
  spoken: string;
}

export function weatherWords(
  now: { place: string; temperature: number; high: number; low: number; words: string; glyph: GlyphName } | null,
): WeatherWords | null {
  if (!now) return null;
  const conditions = now.place ? `${now.words} · ${now.place}` : now.words;
  const range = `H ${now.high}° · L ${now.low}°`;
  return {
    glyph: now.glyph,
    temperature: `${now.temperature}°`,
    conditions,
    range,
    spoken: `${now.temperature} degrees, ${now.words}${now.place ? ` in ${now.place}` : ""}, high ${now.high}, low ${now.low}.`,
  };
}
