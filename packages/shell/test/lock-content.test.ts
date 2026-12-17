/** What the lock says (LK-6, LK-7, LK-9, LK-10) and its one state (scene.ts), its settings and its look. */

import { describe, expect, test } from "bun:test";
import { isLockWidgetList, lockWidgets, showsDetails, showsLive, withWidget } from "../src/lock/index.ts";
import { agentCard, batteryCard, eventCard, noteCard, soon, timerCard, weatherWords } from "../src/lock/lib/cards.ts";
import { cardsFor, liveThings, liveWords } from "../src/lock/lib/content.ts";
import { pickLive, strongest, type yields } from "../src/lock/lib/live.ts";
import { lookOf } from "../src/lock/lib/look.ts";
import { LockScene, type SceneClock } from "../src/lock/lib/scene.ts";
import { layoutLabel } from "../src/lock/lib/status.tsx";
import type { Occurrence } from "../src/shared/calendar/index.ts";
import type { LockSources } from "../src/widgets/index.ts";

const NOW = new Date(2026, 11, 1, 9, 41).getTime();
const event = (start: string, title = "Design review", location = "Room 4"): Occurrence =>
  ({ event: { title, location, allDay: false }, calendarId: "c", start, end: start, recurrenceId: null }) as unknown as Occurrence;

const SOURCES: LockSources = {
  weather: null,
  occurrences: [event("2026-12-01T10:30")],
  battery: { percent: 86, state: "discharging", minutesLeft: 190 },
  timers: [],
  playing: null,
  runs: [],
  asks: [],
  note: null,
  notifications: 0,
};

describe("the cards", () => {
  test("the next event is busy while locked, its title only with details", () => {
    const next = SOURCES.occurrences[0] ?? null;
    expect(eventCard(next, NOW, false, false)).toMatchObject({ label: "Up next", figure: "10:30", line: "Busy · in 49 min", colour: "red" });
    expect(eventCard(next, NOW, false, true)?.line).toBe("Design review · Room 4 · in 49 min");
    expect(eventCard(null, NOW, false, false)).toBeNull();
  });

  test("how soon, in words", () => {
    expect(soon(NOW, NOW)).toBe("now");
    expect(soon(NOW + 49 * 60_000, NOW)).toBe("in 49 min");
    expect(soon(NOW + 3 * 3_600_000, NOW)).toBe("in 3 h");
    expect(soon(new Date(2026, 11, 2, 9, 0).getTime(), NOW)).toBe("tomorrow");
  });

  test("the batteries: the figure, then a device's own, else how it lasts", () => {
    expect(batteryCard(SOURCES.battery)).toMatchObject({ figure: "86%", line: "3 h 10 min left", glyph: "laptop" });
    expect(batteryCard(SOURCES.battery, [{ name: "Headphones", battery: 62 }])?.line).toBe("Headphones 62%");
    expect(batteryCard({ percent: 40, state: "charging" })?.line).toBe("Charging");
    expect(batteryCard(null)).toBeNull();
  });

  test("a timer is “Timer” while locked; an agent says who, how far and how long, never its words; a note is “A note”", () => {
    expect(timerCard({ label: "Tea", left: 192_000, endsAt: NOW + 192_000 }, false, false)).toMatchObject({ figure: "3:12", line: "Timer · ends 9:44" });
    expect(timerCard({ label: "Tea", left: 192_000, endsAt: NOW + 192_000 }, false, true)?.line).toBe("Tea · ends 9:44");
    expect(agentCard({ harnessName: "OpenCode", steps: 3, about: 5, started: NOW - 12 * 60_000, asking: false }, NOW)).toMatchObject({
      label: "OpenCode",
      figure: "3 of 5",
      line: "Working · 12 min",
    });
    expect(agentCard({ harnessName: "OpenCode", steps: 3, about: 5, started: NOW, asking: true }, NOW)?.line).toBe("Unlock to see what it asks");
    expect(noteCard({ title: "Oat milk and coffee", modified: NOW - 29 * 60_000 }, false, false)).toMatchObject({ figure: "A note", line: "Edited 9:12" });
    expect(noteCard({ title: "Oat milk and coffee", modified: NOW }, false, true)?.figure).toBe("Oat milk and coffee");
  });

  test("the weather beside the clock: as it is", () => {
    expect(weatherWords({ place: "Bogotá", temperature: 18, high: 21, low: 12, words: "Clear", glyph: "sun" })).toMatchObject({
      temperature: "18°",
      conditions: "Clear · Bogotá",
      range: "H 21° · L 12°",
    });
  });

  test("the person's cards in order, one with nothing to say left out, the one the live card repeats stepping out", () => {
    expect(cardsFor(["calendar", "battery"], SOURCES, NOW, false, false, null).map((card) => card.kind)).toEqual(["calendar", "battery"]);
    expect(cardsFor(["notes", "battery"], SOURCES, NOW, false, false, null).map((card) => card.kind)).toEqual(["battery"]);
    const run = { ...SOURCES, runs: [{ id: "7", harnessName: "OpenCode", steps: 1, about: 3, started: NOW, asking: false }] };
    expect(cardsFor(["agents", "battery"], run, NOW, false, false, "agent").map((card) => card.kind)).toEqual(["battery"]);
  });
});

describe("one live thing", () => {
  const thing = (key: string, kind: Parameters<typeof yields>[0] & string, since = 0) => ({ key, kind, since }) as const;

  test("the order: a call, an agent that needs you, a timer due, music, an agent at work, a timer, an update; ties the newest", () => {
    expect(strongest([thing("m", "music"), thing("a", "agent"), thing("n", "needs")])?.key).toBe("n");
    expect(strongest([thing("t", "timer"), thing("d", "timer-due")])?.key).toBe("d");
    expect(strongest([thing("old", "music", 1), thing("new", "music", 2)])?.key).toBe("new");
  });

  test("a card keeps its place 10 s unless a higher one comes", () => {
    const things = [thing("m", "music"), thing("new", "music", 5)];
    expect(pickLive(things, { key: "m", at: 0 }, 5_000)?.key).toBe("m");
    expect(pickLive(things, { key: "m", at: 0 }, 10_000)?.key).toBe("new");
    expect(pickLive([...things, thing("n", "needs")], { key: "m", at: 0 }, 1_000)?.key).toBe("n");
  });

  test("from the sources: what asks, a run, a timer due or not, music that plays", () => {
    const sources: LockSources = {
      ...SOURCES,
      asks: [{ key: "ask:1", label: "Dashi asks", since: 1 }],
      timers: [{ id: "t", label: "Tea", left: 30_000, endsAt: NOW + 30_000, since: 2 }],
      playing: { title: "Slow Tide", artist: "Harbour Lights", player: "Spotify", playing: true, art: "", since: 3 },
    };
    expect(liveThings(sources).map((each) => each.kind)).toEqual(["needs", "timer-due", "music"]);
    const music = liveWords({ key: "music", kind: "music", since: 3 }, sources, NOW, false, false);
    expect(music).toMatchObject({ title: "Slow Tide", line: "Harbour Lights · Spotify", playing: true });
    expect(music.buttons.map((button) => button.label)).toEqual(["Pause", "Next"]);
    const tea = liveWords({ key: "timer:t", kind: "timer-due", since: 2 }, sources, NOW, false, false);
    expect(tea).toMatchObject({ title: "Timer", line: "0:30 left · ends 9:41" });
    expect(liveWords({ key: "ask:1", kind: "needs", since: 1 }, sources, NOW, false, false)).toMatchObject({ title: "Dashi needs you", needs: true });
  });
});

describe("the scene", () => {
  function clock() {
    let now = 0;
    const timers: { at: number; run: () => void }[] = [];
    const fake: SceneClock = {
      now: () => now,
      after: (ms, run) => {
        const timer = { at: now + ms, run };
        timers.push(timer);
        return () => timers.splice(timers.indexOf(timer), 1);
      },
    };
    const advance = (ms: number) => {
      now += ms;
      for (const timer of timers.filter((each) => each.at <= now)) timer.run();
    };
    return { fake, advance };
  }

  test("a reach shows the sign-in where it came from; 10 s with nothing typed goes back; typing waits again", () => {
    const time = clock();
    const scene = new LockScene(time.fake);
    expect(scene.getSnapshot()).toMatchObject({ phase: "rest", at: null });
    scene.reach("eDP-1");
    expect(scene.getSnapshot()).toMatchObject({ phase: "reach", at: "eDP-1" });
    time.advance(9_000);
    scene.touch();
    time.advance(9_000);
    expect(scene.getSnapshot().phase).toBe("reach");
    time.advance(1_500);
    expect(scene.getSnapshot().phase).toBe("rest");
  });

  test("typing on another screen brings the sign-in there; a password being checked holds the reach", () => {
    const time = clock();
    const scene = new LockScene(time.fake);
    scene.reach("eDP-1");
    scene.reach("HDMI-A-1");
    expect(scene.getSnapshot().at).toBe("HDMI-A-1");
    scene.hold(true);
    time.advance(20_000);
    expect(scene.getSnapshot().phase).toBe("reach");
    scene.rest();
    expect(scene.getSnapshot()).toMatchObject({ phase: "rest", at: null });
  });
});

describe("settings and look", () => {
  test("the weather and at most two cards, each once; the default set; adding and taking away", () => {
    expect(isLockWidgetList(["weather", "calendar", "battery"])).toBe(true);
    expect(isLockWidgetList(["calendar", "battery", "timer"])).toBe(false);
    expect(isLockWidgetList(["calendar", "calendar"])).toBe(false);
    expect(lockWidgets(undefined)).toEqual({ weather: true, cards: ["calendar", "battery"] });
    expect(withWidget(["weather", "calendar", "battery"], "timer", true)).toEqual(["weather", "calendar", "battery"]);
    expect(withWidget(["weather", "calendar"], "timer", true)).toEqual(["weather", "calendar", "timer"]);
    expect(withWidget(["calendar"], "weather", true)).toEqual(["weather", "calendar"]);
    expect(withWidget(["weather", "calendar"], "weather", false)).toEqual(["calendar"]);
    expect([showsDetails(undefined), showsLive(undefined), showsDetails({ showDetails: true }), showsLive({ live: false })]).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  test("the status says the layout, and a photo is known as one", () => {
    expect([layoutLabel("us"), layoutLabel("de,us"), layoutLabel(undefined)]).toEqual(["EN", "DE", null]);
    const look = lookOf({ appearance: { reduceMotion: true }, keyboard: { layout: "us" }, wallpaper: { path: "/home/alexk/Pictures/sea.jpg" } }, null);
    expect(look).toMatchObject({ reduceMotion: true, reduceTransparency: false, photo: true, status: { layout: "EN", network: null } });
    expect(lookOf({}, null).photo).toBe(false);
  });
});
