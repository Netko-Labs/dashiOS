import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NotesStore } from "../src/shared/notes/index.ts";
import { liveItems } from "../src/widgets/lib/live-fold.ts";
import { noteLines, saveWidgetNote, tickNote } from "../src/widgets/lib/note-edit.ts";
import { Timers } from "../src/widgets/lib/sources/timer.ts";
import { readWidgets } from "../src/widgets/store.ts";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "yuzu-widgets-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("the new column is only the default for a new profile", () => {
  const path = join(root, "widgets.json");
  expect(readWidgets(path).map((w) => [w.kind, w.size])).toEqual([
    ["calendar", "wide"],
    ["weather", "small"],
    ["system", "small"],
    ["notes", "small"],
    ["timer", "small"],
  ]);
  const saved = [{ id: "saved", kind: "clock", size: "wide", showPrivateWhenLocked: true } as const];
  writeFileSync(path, JSON.stringify({ widgets: saved }));
  expect(readWidgets(path)).toEqual(saved);
  writeFileSync(path, JSON.stringify({ widgets: [] }));
  expect(readWidgets(path)).toEqual([]);
});

test("a check changes only its own Markdown marker and rejects a stale second edit", () => {
  const store = new NotesStore(root);
  const body = "Review\n\n  * [ ] Palette\n- [x] Type\n\nKeep the rest";
  const note = store.create({ title: "Release", body });
  const task = noteLines(note).find((line) => line.text === "Palette");
  if (!task) throw new Error("missing task");
  expect(task.checked).toBe(false);
  const checked = tickNote(note.body, task.index, true);
  expect(checked).toBe(note.body.replace("[ ]", "[x]"));
  expect(saveWidgetNote(note, checked, store)).toBe("saved");
  const changed = store.read(note.id);
  expect(changed.body).toBe(checked);
  expect(changed.title).toBe(note.title);
  expect(saveWidgetNote(note, "stale", store)).toBe("changed");
  expect(store.read(note.id).body).toBe(checked);
  expect(tickNote(checked, task.index, false)).toBe(note.body);
});

test("reset cancels the alarm and waits for Start before scheduling the full duration", () => {
  let now = 0;
  const alarms = new Set<number>();
  const timers = new Timers(undefined, {
    now: () => now,
    at: (time) => {
      alarms.add(time);
      return () => alarms.delete(time);
    },
  });
  const tea = timers.start("Tea", 5);
  expect([...alarms]).toEqual([300000]);
  now = 25000;
  timers.reset(tea.id);
  expect(alarms.size).toBe(0);
  expect(timers.getSnapshot()[0]).toMatchObject({ endsAt: null, left: 300000 });
  timers.resume(tea.id);
  expect([...alarms]).toEqual([325000]);
});

test("the inline timer leaves other, pinned and due timers in the live stack", () => {
  const timers = new Timers(undefined, { now: () => 0, at: () => () => {} });
  timers.start("Earlier", 10);
  timers.start("New", 5);
  const [other, item] = timers.onAir(1000);
  if (!item || !other) throw new Error("timers missing");
  const view = { holder: item.key, item, standby: [other], houseDown: false, pinned: null };
  expect(liveItems(view, ["timer"], item.key)).toEqual([other]);
  expect(liveItems(view, ["timer"])).toEqual([item, other]);
  expect(liveItems({ ...view, pinned: item.key }, ["timer"], item.key)).toEqual([item, other]);
  const due = timers.onAir(300000)[1];
  if (!due) throw new Error("timer missing");
  expect(liveItems({ ...view, item: due }, ["timer"], due.key)).toEqual([due, other]);
});
