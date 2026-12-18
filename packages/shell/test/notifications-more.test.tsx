import { expect, test } from "bun:test";
import { isSeparator, type MenuEntry } from "@dashi/ui";
import { type NativeEvent, type NativeTransport, render } from "@mirinjs/metal";
import { BannerMore } from "../src/notifications/banner-more.tsx";
import { Banner } from "../src/notifications/lib/banner.tsx";
import { moreEntries, splitActions } from "../src/notifications/lib/more.tsx";
import { NotificationStore } from "../src/notifications/store.ts";
import type { NotifyInput, StoreEvent } from "../src/notifications/types.ts";
import { settle } from "./support/time.ts";

// Notifications' More (v10 menus, 8; D1735): past three actions, two buttons and More, whose menu holds
// the rest, a line after a run that shares its first word; with three or fewer there is no More.

const CALL = [
  { key: "join", label: "Join Call" },
  { key: "snooze", label: "Snooze" },
  { key: "snooze-hour", label: "Snooze 1 Hour" },
  { key: "snooze-tomorrow", label: "Snooze Until Tomorrow" },
  { key: "show", label: "Show in Calendar" },
];

const input = (actions: NotifyInput["actions"]): NotifyInput => ({
  appName: "Calendar",
  appIcon: "",
  summary: "Design review in 10 minutes",
  body: "Room 4 · video call · with Alex Kim",
  actions,
  urgency: "normal",
  expireTimeout: -1,
  imagePath: "",
  desktopEntry: "dev.dashi.calendar",
  category: "",
  transient: false,
  resident: false,
});

const words = (entries: readonly MenuEntry[]) => entries.map((entry) => (isSeparator(entry) ? "-" : entry.label));

function posted(actions: NotifyInput["actions"]) {
  const timers: number[] = [];
  const store = new NotificationStore({ schedule: (_run, ms) => (timers.push(ms), () => {}), now: () => 1_000 });
  const events: StoreEvent[] = [];
  store.onEvent((event) => events.push(event));
  const id = store.notify(input(actions));
  return { store, id, events, timers };
}

function drawn(node: Parameters<typeof render>[0]) {
  const listeners: ((event: NativeEvent) => void)[] = [];
  const transport: NativeTransport = { send() {}, onEvent: (listener) => listeners.push(listener), onClose() {}, simulate() {}, close() {} };
  const root = render(node, transport);
  const press = async (testID: string, bounds?: { x: number; y: number; width: number; height: number }) => {
    await settle();
    const nodeId = root.nodeId(testID);
    if (!nodeId) throw new Error(`no node ${testID}`);
    for (const listener of listeners) listener({ type: "press", nodeId, ...(bounds ? { bounds } : {}) });
    await settle();
  };
  return { root, press };
}

test("three actions or fewer are all buttons; past three, two buttons and More with the rest", () => {
  expect(splitActions({ actions: CALL.slice(0, 3) })).toEqual({ buttons: CALL.slice(0, 3), more: [] });
  expect(splitActions({ actions: [{ key: "default", label: "" }, ...CALL] })).toEqual({ buttons: CALL.slice(0, 2), more: CALL.slice(2) });
});

test("More's rows are the mockup's: a line between the Snoozes and Show in Calendar, none among unrelated rows", () => {
  expect(words(moreEntries(CALL.slice(2), () => {}))).toEqual(["Snooze 1 Hour", "Snooze Until Tomorrow", "-", "Show in Calendar"]);
  expect(words(moreEntries([CALL[4], ...CALL.slice(2, 4)] as never, () => {}))).toEqual(["Show in Calendar", "-", "Snooze 1 Hour", "Snooze Until Tomorrow"]);
  expect(
    words(
      moreEntries(
        [
          { key: "a", label: "Archive" },
          { key: "r", label: "Mark Read" },
        ],
        () => {},
      ),
    ),
  ).toEqual(["Archive", "Mark Read"]);
});

test("the banner shows Join Call, Snooze and More; More gives where its button is", async () => {
  const { store, id } = posted(CALL);
  const opened: unknown[] = [];
  const { root, press } = drawn(<Banner store={store} id={id} onMore={(button) => opened.push(button)} />);
  await settle();
  expect(root.nodeId("banner-action:join")).toBeTruthy();
  expect(root.nodeId("banner-action:snooze")).toBeTruthy();
  expect(root.nodeId("banner-action:snooze-hour")).toBeFalsy();
  await press("banner-more", { x: 300, y: 100, width: 60, height: 24 });
  expect(opened).toEqual([{ x: 300, y: 100, width: 60, height: 24 }]);
  root.unmount();
  const three = posted(CALL.slice(0, 3));
  const plain = drawn(<Banner store={three.store} id={three.id} onMore={() => {}} />);
  await settle();
  expect(plain.root.nodeId("banner-more")).toBeFalsy();
  plain.root.unmount();
});

test("the banner's More menu holds the banner, hangs where it is told, and runs a row", async () => {
  const { store, id, events, timers } = posted(CALL);
  const closed: string[] = [];
  const { root, press } = drawn(<BannerMore store={store} at={{ id, right: 24, y: 150 }} width={1280} onClose={() => closed.push("closed")} />);
  await settle();
  expect(root.nodeId(`note-more:${id}`)).toBeTruthy();
  // The pointer leaving the banner for its menu starts no countdown while the menu is open.
  const before = timers.length;
  store.hold(id, false);
  expect(timers.length).toBe(before);
  await press(`note-more:${id}:Snooze Until Tomorrow`);
  expect(events).toContainEqual({ type: "action", id, key: "snooze-tomorrow" });
  expect(closed).toContain("closed");
  root.unmount();
});
