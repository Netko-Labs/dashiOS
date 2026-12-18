import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type NativeEvent, type NativeRoot, type NativeTransport, render } from "@mirinjs/metal";
import { eventMenuItems, eventText, moveToRows } from "../apps/calendar/lib/event-menu.ts";
import { CalendarModel } from "../apps/calendar/lib/model.ts";
import { CalendarWindow } from "../apps/calendar/lib/views/view.tsx";
import type { Clipboard } from "../apps/kit/index.ts";
import { CalendarStore } from "../src/shared/calendar/store.ts";
import type { Occurrence } from "../src/shared/calendar/types.ts";
import type { ClockPrefs } from "../src/shared/time/index.ts";
import { settle } from "./support/time.ts";

// An event's right-click menu (the approved menus, 18 Dec): opened on a block in the week, each row run.

let dir = "";
let model: CalendarModel;
let root: NativeRoot;
let listeners: ((event: NativeEvent) => void)[] = [];
let copied: string[] = [];

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "dashi-calendar-menu-"));
  model = new CalendarModel(new CalendarStore(dir), () => new Date("2026-11-05T08:00:00"), { view: "week", day: "2026-11-05" });
  copied = [];
  const clipboard = { canWrite: true, writeText: async (text: string) => copied.push(text) > 0, readText: async () => null } as Clipboard;
  listeners = [];
  const transport: NativeTransport = { send() {}, onEvent: (listener) => listeners.push(listener), onClose() {}, simulate() {}, close() {} };
  root = render(<CalendarWindow model={model} chooser={{ choose: async () => null }} clipboard={clipboard} />, transport);
  await settle();
});
afterEach(() => {
  root.unmount();
  rmSync(dir, { recursive: true, force: true });
});

const id = (testID: string): string => {
  const found = root.nodeId(testID);
  if (!found) throw new Error(`no node ${testID}`);
  return found;
};
const emit = async (event: NativeEvent): Promise<void> => {
  for (const listener of listeners) listener(event);
  await settle();
};
const titles = (): string[] => (model.calendar("Home")?.events ?? []).map((event) => event.title).sort();

/** Right-clicks the block and chooses `label` in its menu. */
async function choose(block: string, label: string): Promise<void> {
  await emit({ type: "contextmenu", nodeId: id(block), x: 300, y: 200 } as NativeEvent);
  expect(root.nodeId("menu")).toBeTruthy();
  await emit({ type: "press", nodeId: id(`menu:${label}`) });
  expect(root.nodeId("menu")).toBeUndefined();
}

test("a right click on an event picks it and opens its menu; Duplicate, Copy, Open, Edit Event… and Delete do what they say", async () => {
  model.addEvent("Home", { title: "Review", allDay: false, start: "2026-11-03T09:00", end: "2026-11-03T10:00", location: "Room 4" });
  await settle();
  const block = `event:Home:${model.calendar("Home")?.events[0]?.uid}:2026-11-03T09:00`;
  await choose(block, "Duplicate");
  expect(titles()).toEqual(["Review", "Review"]);
  await choose(block, "Copy");
  expect(copied).toHaveLength(1);
  expect(copied[0]?.split("\n")[0]).toBe("Review");
  expect(copied[0]?.split("\n")[2]).toBe("Room 4");
  await choose(block, "Open");
  expect(root.nodeId("popover")).toBeTruthy();
  await emit({ type: "windowkey", nodeId: id("popover:keys"), key: "escape", ctrl: false, alt: false, shift: false, meta: false, repeat: false });
  await choose(block, "Edit Event…");
  expect(root.nodeId("popover")).toBeUndefined();
  expect(root.nodeId("event-sheet")).toBeTruthy();
});

test("Delete from the menu deletes a one-time event and keeps Undo", async () => {
  model.addEvent("Home", { title: "Review", allDay: false, start: "2026-11-03T09:00", end: "2026-11-03T10:00" });
  await settle();
  await choose(`event:Home:${model.calendar("Home")?.events[0]?.uid}:2026-11-03T09:00`, "Delete");
  expect(titles()).toEqual([]);
  expect(model.undo.state.undoName).toBe("Delete Event");
});

const prefs: ClockPrefs = { locale: "en-US", hour24: false, showDate: false };
const review = {
  calendarId: "work",
  event: { uid: "u1", title: "Design review", allDay: false, location: "Room 4" },
  start: "2026-12-15T10:00",
  end: "2026-12-15T11:30",
} as unknown as Occurrence;

test("the menu's rows, as approved, and Move to's rows tick the event's own calendar", () => {
  const ran: string[] = [];
  const actions = {
    open: () => ran.push("open"),
    edit: () => ran.push("edit"),
    duplicate: () => ran.push("duplicate"),
    moveTo: (to: string) => ran.push(`move ${to}`),
    copy: () => ran.push("copy"),
    delete: () => ran.push("delete"),
    canCopy: true,
  };
  const targets = [
    { calendar: { id: "home", name: "Home" }, color: "blue" },
    { calendar: { id: "work", name: "Work" }, color: "teal" },
  ];
  const items = eventMenuItems(review, targets, actions);
  expect(items.map((item) => (item.type === "separator" ? "-" : `${item.label}${item.keys ? ` ${item.keys}` : ""}`))).toEqual([
    "Open",
    "Edit Event… ❖E",
    "-",
    "Duplicate ❖D",
    "Move to",
    "Copy ❖C",
    "-",
    "Delete ⌫",
  ]);
  const moveTo = items[4];
  expect(moveTo && moveTo.type !== "separator" ? moveTo.items?.length : 0).toBe(2);
  const rows = moveToRows(review, targets, actions.moveTo);
  expect(rows.map((row) => [row.label, row.checked, row.glyphColor])).toEqual([
    ["Home", false, "blue"],
    ["Work", true, "teal"],
  ]);
  for (const row of rows) row.onPress();
  expect(ran).toEqual(["move home"]);
  expect(eventText(review, prefs)).toBe("Design review\nTue, Dec 15, 10:00 AM – 11:30 AM\nRoom 4");
});

test("Move to puts the whole event in the other calendar, as one step Undo takes back", async () => {
  const work = model.createCalendar("Work");
  model.addEvent("Home", { title: "Review", allDay: false, start: "2026-11-03T09:00", end: "2026-11-03T10:00", repeat: { freq: "weekly", interval: 1 } });
  await settle();
  const event = model.calendar("Home")?.events[0];
  if (!work || !event) throw new Error("no event");
  expect(model.moveEvent({ calendarId: "Home", event }, work.id)).toBe(true);
  expect(titles()).toEqual([]);
  expect(model.calendar(work.id)?.events.map((each) => [each.title, each.start, each.repeat !== null])).toEqual([["Review", "2026-11-03T09:00", true]]);
  expect(model.undo.state.undoName).toBe("Move Event");
});
