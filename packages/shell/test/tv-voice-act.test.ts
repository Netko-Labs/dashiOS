import { describe, expect, test } from "bun:test";
import type { Entry } from "../src/shared/app-entries/index.ts";
import { type Calendar, makeEvent } from "../src/shared/calendar/index.ts";
import type { Film } from "../src/shared/films/index.ts";
import { DEFAULT_CLOCK_PREFS } from "../src/shared/time/index.ts";
import { type ActNeeds, CANT_YET, LIBRARY, TOASTI, tvActor } from "../src/television/lib/voice/act.ts";
import { todayAnswer } from "../src/television/lib/voice/answers.ts";

const entry = (id: string, name: string): Entry => ({ id, name, icon: "", exec: [`/usr/bin/${name.toLowerCase()}`], keywords: [] });
const library = entry(LIBRARY, "Library");
const toasti = entry(TOASTI, "Toasti");
const film: Film = { path: "/home/a/Videos/Cloud Ferry.mkv", name: "Cloud Ferry", folder: "", mtime: 0, size: 1 };
const prefs = { ...DEFAULT_CLOCK_PREFS, hour24: true };
const NOW = new Date(2026, 11, 18, 9, 41);

function needs(more: Partial<ActNeeds> = {}) {
  const opened: Array<{ id: string; args: readonly string[] | undefined }> = [];
  const keys: string[] = [];
  let homes = 0;
  const all: ActNeeds = {
    apps: () => [library, toasti],
    films: async () => [film],
    installed: (id) => [library, toasti].find((each) => each.id === id),
    open: (app, args) => void opened.push({ id: app.id, args }),
    home: () => void (homes += 1),
    key: async (name) => {
      keys.push(name);
      return name !== "media-play";
    },
    calendars: () => [],
    now: () => NOW,
    prefs: () => prefs,
    ...more,
  };
  return { act: tvActor(all), opened, keys, homes: () => homes };
}

function calendar(events: Calendar["events"]): Calendar {
  return { id: "home", name: "Home", color: "", events, headerExtra: [], timezones: [], preserved: [], problems: [] };
}

describe("what Dashi does by itself on a TV", () => {
  test("opens an app the home's way, and plays a film in Library given on its command line", async () => {
    const t = needs();
    expect(await t.act("Open Toasti")).toEqual({ kind: "done", outcome: "Opening Toasti", app: TOASTI });
    expect(await t.act("Play Cloud Ferry")).toEqual({ kind: "done", outcome: "Playing Cloud Ferry", app: LIBRARY });
    expect(t.opened).toEqual([
      { id: TOASTI, args: undefined },
      { id: LIBRARY, args: [film.path] },
    ]);
  });

  test("searches in Toasti", async () => {
    const t = needs();
    expect(await t.act("search for otters")).toEqual({ kind: "done", outcome: "Searching for “otters”", app: TOASTI });
    expect(t.opened).toEqual([{ id: TOASTI, args: ["https://duckduckgo.com/?q=otters"] }]);
  });

  test("the remote's keys: pause, and a resume with nothing to resume says so", async () => {
    const t = needs();
    expect(await t.act("Pause")).toEqual({ kind: "done", outcome: "Paused" });
    expect(await t.act("Resume")).toEqual({ kind: "missed", why: "Nothing is playing." });
    expect(await t.act("louder")).toEqual({ kind: "done", outcome: "Louder" });
    expect(t.keys).toEqual(["media-pause", "media-play", "volume-up"]);
  });

  test("home, the time and the date", async () => {
    const t = needs();
    expect(await t.act("Go home")).toEqual({ kind: "done", outcome: "Home" });
    expect(t.homes()).toBe(1);
    expect(await t.act("What time is it?")).toEqual({ kind: "answer", answer: "It’s 09:41." });
    expect(await t.act("What's the date?")).toEqual({ kind: "answer", answer: "It’s Friday, December 18." });
  });

  test("a wish no rule knows goes to the agent's seam; without one, Dashi can't do it yet", async () => {
    expect(await needs().act("Book a table for two")).toEqual(CANT_YET);
    const t = needs({ agent: async (text) => ({ kind: "missed", why: `agent: ${text}` }) });
    expect(await t.act("Book a table for two")).toEqual({ kind: "missed", why: "agent: Book a table for two" });
  });

  test("an app that isn't installed is said so", async () => {
    const t = needs({ installed: () => undefined });
    expect(await t.act("search for otters")).toEqual({ kind: "missed", why: "Toasti isn’t on this TV, so the web can’t open." });
  });
});

describe("what's on today", () => {
  test("nothing left today", () => {
    expect(todayAnswer([], NOW, prefs)).toEqual({ kind: "answer", answer: "Nothing’s on your calendar for the rest of today." });
  });

  test("today's events still to come, said and listed; the ones over are left out", () => {
    const events = [
      makeEvent({ title: "Breakfast", start: "2026-12-18T08:00", end: "2026-12-18T09:00", allDay: false }),
      makeEvent({ title: "Standup", start: "2026-12-18T10:00", end: "2026-12-18T10:15", allDay: false }),
      makeEvent({ title: "Laura’s birthday", start: "2026-12-18T00:00", end: "2026-12-19T00:00", allDay: true }),
      makeEvent({ title: "Dinner", start: "2026-12-18T19:30", end: "2026-12-18T21:00", allDay: false }),
      makeEvent({ title: "Tomorrow", start: "2026-12-19T10:00", end: "2026-12-19T11:00", allDay: false }),
    ];
    const answer = todayAnswer([calendar(events)], NOW, prefs);
    expect(answer.kind).toBe("answer");
    if (answer.kind !== "answer") return;
    expect(answer.answer).toBe("You have 3 things today: Laura’s birthday, Standup at 10:00 and Dinner at 19:30.");
    expect(answer.card?.rows.map((row) => [row.when, row.what])).toEqual([
      ["All day", "Laura’s birthday"],
      ["10:00", "Standup"],
      ["19:30", "Dinner"],
    ]);
  });
});
