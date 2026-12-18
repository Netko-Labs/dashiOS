/** Calendar on a TV (D1719): the month's ring, a day's list, an event's page, the question before a delete, and Back. */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TvKey } from "@dashi/ui/tv";
import { CalendarModel } from "../apps/calendar/lib/model.ts";
import { TvCalendar } from "../apps/calendar/lib/tv/model.ts";
import { askWords, emptyWords, eventPage, pageWords, rowOf } from "../apps/calendar/lib/tv/words.ts";
import { CalendarStore } from "../src/shared/calendar/store.ts";
import { DEFAULT_CLOCK_PREFS } from "../src/shared/time/index.ts";

const MOVE = (direction: "up" | "down" | "left" | "right"): TvKey => ({ kind: "move", direction });
const CENTER: TvKey = { kind: "choose", held: false };
const BACK: TvKey = { kind: "back", held: false };
const PREFS = DEFAULT_CLOCK_PREFS;

let root = "";
let model: CalendarModel;
let left = 0;
let tv: TvCalendar;
// Thursday, November 5, 2026.
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "dashi-calendar-tv-"));
  model = new CalendarModel(new CalendarStore(root), () => new Date("2026-11-05T10:00:00"));
  model.createCalendar("Work");
  left = 0;
  tv = new TvCalendar(model, () => left++);
});
afterEach(() => {
  tv.close();
  rmSync(root, { recursive: true, force: true });
});

const press = (...keys: TvKey[]): void => {
  for (const key of keys) tv.key(key);
};
const at = () => tv.getSnapshot();
const names = (): string[] => at().events.map((occurrence) => occurrence.event.title);
const held = (calendar: string): string[] => (model.calendar(calendar)?.events ?? []).map((event) => event.title);

/** A day with three things on it, in two calendars. */
function busyDay(): void {
  model.saveEvent("Home", null, {
    title: "Lunch",
    allDay: false,
    start: "2026-11-05T12:00",
    end: "2026-11-05T13:00",
    location: "Kitchen",
    notes: "Bring bread\nand cheese",
  });
  model.saveEvent("Work", null, { title: "Stand-up", allDay: false, start: "2026-11-05T09:30", end: "2026-11-05T09:45" });
  model.saveEvent("Home", null, { title: "Market day", allDay: true, start: "2026-11-05T00:00", end: "2026-11-06T00:00" });
}

test("the ring starts on today and goes a day sideways, a week up or down", () => {
  expect([at().level, at().selected, at().today]).toEqual(["month", "2026-11-05", "2026-11-05"]);
  press(MOVE("right"));
  expect(at().selected).toBe("2026-11-06");
  press(MOVE("down"));
  expect(at().selected).toBe("2026-11-13");
  press(MOVE("left"), MOVE("up"));
  expect([at().selected, at().anchor.slice(0, 7)]).toEqual(["2026-11-05", "2026-11"]);
});

test("past the month's edge is the month before or after, the ring on the day a step away", () => {
  press(MOVE("up"));
  // A week before November 5 is October 29: October is shown.
  expect([at().selected, at().anchor.slice(0, 7)]).toEqual(["2026-10-29", "2026-10"]);
  press(MOVE("down"), MOVE("left"), MOVE("left"), MOVE("left"), MOVE("left"));
  expect([at().selected, at().anchor.slice(0, 7)]).toEqual(["2026-11-01", "2026-11"]);
  press(MOVE("left"));
  expect([at().selected, at().anchor.slice(0, 7)]).toEqual(["2026-10-31", "2026-10"]);
  press(MOVE("right"), MOVE("down"), MOVE("down"), MOVE("down"), MOVE("down"), MOVE("down"));
  // Five weeks after November 1 is December 6.
  expect([at().selected, at().anchor.slice(0, 7)]).toEqual(["2026-12-06", "2026-12"]);
});

test("Back from another month goes to today, and from today's month out of Calendar", () => {
  press(MOVE("down"), MOVE("down"), MOVE("down"), MOVE("down"));
  expect(at().selected).toBe("2026-12-03");
  expect(pageWords(at(), PREFS).hint).toContain("Back goes to today");
  press(BACK);
  expect([at().selected, at().anchor, left]).toEqual(["2026-11-05", "2026-11-05", 0]);
  // Another day of this month is still this month: Back leaves.
  press(MOVE("right"), BACK);
  expect([at().selected, left]).toEqual(["2026-11-06", 1]);
});

test("a button kept down says it once", () => {
  press({ kind: "back", held: true }, { kind: "choose", held: true });
  expect([left, at().level]).toEqual([0, "month"]);
});

test("the month marks the days with something on them, and lists the chosen day's, all day first", () => {
  busyDay();
  expect([...at().busy]).toEqual(["2026-11-05"]);
  expect(names()).toEqual(["Market day", "Stand-up", "Lunch"]);
  expect(at().bare).toBe(false);
  press(MOVE("right"));
  expect(names()).toEqual([]);
  expect(emptyWords(at(), "~/calendars")).toEqual(["Nothing on this day"]);
});

test("with no event anywhere the list says where calendars come from", () => {
  expect(at().bare).toBe(true);
  expect(emptyWords(at(), "~/calendars").join(" ")).toContain(".ics file in ~/calendars");
});

test("Center opens the day: Up and Down walk its events, Left and Right change the day, Back is the month", () => {
  busyDay();
  press(CENTER);
  expect([at().level, at().row]).toEqual(["day", 0]);
  press(MOVE("up"));
  expect(at().row).toBe(0);
  press(MOVE("down"), MOVE("down"));
  expect(at().row).toBe(2);
  expect(pageWords(at(), PREFS)).toMatchObject({ title: "Thursday, November 5", where: "November 2026  ·  Today", count: "3 of 3" });
  // After the day's events is the row that adds one, and nothing past it.
  press(MOVE("down"), MOVE("down"));
  expect([at().row, pageWords(at(), PREFS).count]).toEqual([3, null]);
  press(MOVE("up"));
  press(MOVE("right"));
  expect([at().level, at().selected, at().row, names()]).toEqual(["day", "2026-11-06", 0, []]);
  expect(pageWords(at(), PREFS)).toMatchObject({ title: "Friday, November 6", where: "November 2026  ·  Tomorrow", count: null });
  press(MOVE("left"), BACK);
  expect([at().level, at().selected, left]).toEqual(["month", "2026-11-05", 0]);
});

test("an event's page says when, where, its calendar and its notes", () => {
  busyDay();
  press(CENTER, MOVE("down"), MOVE("down"), CENTER);
  const view = at();
  expect([view.level, view.event?.event.title, view.buttons.map((button) => button.words)]).toEqual(["event", "Lunch", ["Delete…"]]);
  if (!view.event) throw new Error("no event");
  expect(eventPage(view.event, model.calendar("Home"), PREFS)).toEqual({
    summary: "Thursday, November 5",
    byline: "12:00 PM – 1:00 PM",
    status: null,
    facts: [
      { label: "Calendar", value: "Home" },
      { label: "Where", value: "Kitchen" },
    ],
    body: ["Bring bread", "and cheese"],
  });
  expect(rowOf(view.event, model.calendar("Home"), PREFS)).toMatchObject({ name: "Lunch", about: "12:00 PM – 1:00 PM  ·  Kitchen  ·  Home" });
  // Beside the month there is no room for where.
  expect(rowOf(view.event, model.calendar("Home"), PREFS, false).about).toBe("12:00 PM – 1:00 PM  ·  Home");
  expect(pageWords(view, PREFS)).toMatchObject({ title: "Lunch", where: "November 2026  ›  Thursday, November 5" });
  press(BACK);
  expect([at().level, at().row]).toEqual(["day", 2]);
});

test("an event over several days names them, and one with no hours says so", () => {
  model.saveEvent("Home", null, { title: "Fair", allDay: true, start: "2026-11-05T00:00", end: "2026-11-08T00:00" });
  model.saveEvent("Work", null, { title: "Night shift", allDay: false, start: "2026-11-05T22:00", end: "2026-11-06T06:00" });
  const [fair, shift] = at().events;
  if (!fair || !shift) throw new Error("no events");
  expect(eventPage(fair, model.calendar("Home"), PREFS)).toMatchObject({ summary: "Thu, Nov 5 – Sat, Nov 7", byline: "All day" });
  expect(eventPage(shift, model.calendar("Work"), PREFS)).toMatchObject({ summary: "Thu, Nov 5, 10:00 PM – Fri, Nov 6, 6:00 AM", byline: "" });
  model.saveEvent("Home", null, { title: "Holiday", allDay: true, start: "2026-11-06T00:00", end: "2026-11-07T00:00" });
  press(MOVE("right"));
  const holiday = at().events.find((each) => each.event.title === "Holiday");
  if (!holiday) throw new Error("no holiday");
  expect(eventPage(holiday, model.calendar("Home"), PREFS)).toMatchObject({ summary: "Friday, November 6", byline: "All day" });
});

test("Delete asks first, Cancel under the ring; Back and Cancel keep the event", () => {
  busyDay();
  press(CENTER, MOVE("down"), MOVE("down"), CENTER, CENTER);
  expect([at().level, at().at, at().buttons.map((button) => button.words)]).toEqual(["ask", 0, ["Cancel", "Delete"]]);
  if (!at().event) throw new Error("no event");
  expect(askWords(at().event as NonNullable<ReturnType<typeof at>["event"]>, model.calendar("Home")).question).toBe("Delete “Lunch”?");
  press(CENTER);
  expect([at().level, held("Home")]).toEqual(["event", ["Lunch", "Market day"]]);
  press(CENTER, MOVE("right"), BACK);
  expect([at().level, held("Home")]).toEqual(["event", ["Lunch", "Market day"]]);
});

test("Delete takes the event out of its file and goes back to its day", () => {
  busyDay();
  press(CENTER, MOVE("down"), MOVE("down"), CENTER, CENTER, MOVE("right"), CENTER);
  expect([at().level, at().row, names(), held("Home")]).toEqual(["day", 1, ["Market day", "Stand-up"], ["Market day"]]);
  // And what the files say is what a new model reads.
  expect(new CalendarStore(root).ensureDefault().calendars.flatMap((calendar) => calendar.events.map((event) => event.title))).toEqual([
    "Market day",
    "Stand-up",
  ]);
});

test("a repeat asks which of its times, as the desktop does: this one alone leaves the others", () => {
  model.saveEvent("Work", null, {
    title: "Review",
    allDay: false,
    start: "2026-11-05T15:00",
    end: "2026-11-05T16:00",
    repeat: { freq: "weekly", interval: 1 },
  });
  press(CENTER, CENTER);
  const view = at();
  if (!view.event) throw new Error("no event");
  expect(eventPage(view.event, model.calendar("Work"), PREFS).status).toBe("Every week");
  press(CENTER);
  expect(at().buttons.map((button) => button.words)).toEqual(["Cancel", "This event", "This and following", "All events"]);
  press(MOVE("right"), CENTER);
  expect([at().level, names(), held("Work")]).toEqual(["day", [], ["Review"]]);
  press(BACK, MOVE("down"), CENTER);
  expect([at().selected, names()]).toEqual(["2026-11-12", ["Review"]]);
  // All of them, from the next week's.
  press(CENTER, CENTER, MOVE("right"), MOVE("right"), MOVE("right"), CENTER);
  expect([at().level, held("Work")]).toEqual(["day", []]);
});

test("the row after a day's events adds one: its name is typed, and it lasts that day", () => {
  press(MOVE("right"), CENTER, CENTER);
  expect([at().level, at().selected, pageWords(at(), PREFS).title]).toEqual(["typing", "2026-11-06", "New event"]);
  // The last key with nothing typed adds nothing.
  tv.pressKey(4, 8);
  expect([at().level, held("Home")]).toEqual(["typing", []]);
  press({ kind: "text", text: "Dinner" }, { kind: "text", text: "s" }, BACK);
  expect(at().typing.text).toBe("Dinner");
  tv.pressKey(4, 8);
  expect([at().level, names(), at().row, pageWords(at(), PREFS).count]).toEqual(["day", ["Dinner"], 0, "1 of 1"]);
  const made = model.calendar("Home")?.events[0];
  expect([made?.title, made?.allDay, made?.start, made?.end]).toEqual(["Dinner", true, "2026-11-06T00:00", "2026-11-07T00:00"]);
});

test("Back with nothing typed leaves the event unmade, and the ring goes to the one that is made", () => {
  busyDay();
  press(CENTER, MOVE("down"), MOVE("down"), MOVE("down"), CENTER, BACK);
  expect([at().level, at().row, names().length]).toEqual(["day", 3, 3]);
  press(CENTER, { kind: "text", text: "Zoo" });
  tv.pressKey(4, 8);
  // All day, so among the first: after "Market day" by name.
  expect([names(), at().row]).toEqual([["Market day", "Zoo", "Stand-up", "Lunch"], 1]);
});

test("an event that goes while its page is up leaves its day's page", () => {
  busyDay();
  press(CENTER, CENTER);
  expect(at().event?.event.title).toBe("Market day");
  const uid = at().event?.event.uid ?? "";
  model.deleteEvent("Home", uid);
  expect([at().level, names()]).toEqual(["day", ["Stand-up", "Lunch"]]);
});

test("asked for a day, Calendar shows that day's page in its month", () => {
  tv.open("2027-01-15");
  expect([at().level, at().selected, at().anchor]).toEqual(["day", "2027-01-15", "2027-01-15"]);
  expect(model.getSnapshot().view).toBe("month");
  press(BACK, BACK);
  expect([at().level, at().selected, left]).toEqual(["month", "2026-11-05", 0]);
});

test("the weeks start on the region's first day, and what went wrong is said until the next press", () => {
  model.saveEvent("Home", null, { title: "Lunch", allDay: false, start: "2026-10-26T12:00", end: "2026-10-26T13:00" });
  // From a Sunday November's weeks begin on November 1; from a Monday, on October 26.
  expect([...at().busy]).toEqual([]);
  tv.setFirstDay(1);
  expect([...at().busy]).toEqual(["2026-10-26"]);
  model.fail("The calendars could not be read.");
  expect(pageWords(at(), PREFS).hint).toBe("The calendars could not be read.");
  press(MOVE("right"));
  expect(pageWords(at(), PREFS).hint).toContain("Center opens the day");
});
