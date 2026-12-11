/**
 * Notifications' 0.11 rework (decisions.md D1570 to D1579): each app's choices, Focus and what it lets through, its
 * schedule, previews, the list kept for seven days, pictures sent as pixels, inline replies, sounds and the Dock's
 * counts.
 */

import { describe, expect, test } from "bun:test";
import { DockBadges } from "../src/dock/badges.ts";
import {
  appKeyOf,
  appPolicy,
  appSummary,
  countsOff,
  focusWindow,
  hidesPreview,
  isAppChoices,
  keepFocusSchedule,
  NotificationStore,
  type NotifyInput,
  windowEnd,
  withAppChoice,
} from "../src/notifications/index.ts";
import { KEEP_DAYS_MS, keptText, readKept } from "../src/notifications/lib/keep.ts";
import { parseNotify } from "../src/notifications/lib/parse.ts";
import { encodePng, readPicture, shrink } from "../src/notifications/lib/picture.ts";
import { CAPABILITIES, notificationsInterface } from "../src/notifications/lib/server.ts";
import type { StoreEvent } from "../src/notifications/types.ts";
import { FlagsStore } from "../src/shared/control-center/index.ts";
import { Variant } from "../src/shared/dbus/index.ts";
import { soundFor } from "../src/shared/sounds/index.ts";

const input = (over: Partial<NotifyInput> = {}): NotifyInput => ({
  appName: "Element",
  appIcon: "",
  summary: "Ana",
  body: "Can you send me the build?",
  actions: [],
  urgency: "normal",
  expireTimeout: -1,
  imagePath: "",
  desktopEntry: "im.riot.Riot",
  category: "",
  transient: false,
  resident: false,
  ...over,
});

const quietStore = (): { store: NotificationStore; events: StoreEvent[] } => {
  const store = new NotificationStore({ schedule: () => () => {}, now: () => 1_000 });
  const events: StoreEvent[] = [];
  store.onEvent((event) => events.push(event));
  return { store, events };
};

describe("each app's choices", () => {
  test("kept by desktop entry, else by name; only what differs from the default", () => {
    expect(appKeyOf({ desktopEntry: "im.riot.Riot", appName: "Element" })).toBe("im.riot.Riot");
    expect(appKeyOf({ desktopEntry: "", appName: "Element" })).toBe("Element");
    expect(appKeyOf({ desktopEntry: "", appName: "" })).toBe("");
    const apps = withAppChoice(undefined, "im.riot.Riot", { show: "stays", sound: false });
    expect(apps).toEqual({ "im.riot.Riot": { show: "stays", sound: false } });
    expect(withAppChoice(apps, "im.riot.Riot", { show: "banner", sound: true })).toEqual({});
    expect(isAppChoices({ "im.riot.Riot": { show: "stays" } })).toBe(true);
    expect(isAppChoices({ "im.riot.Riot": { show: "loud" } })).toBe(false);
    expect(isAppChoices({ "../x": {} })).toBe(false);
  });

  test("the summary says what the board says", () => {
    expect(appSummary(appPolicy(undefined, "x"))).toBe("Banner · sound · count on the Dock");
    expect(appSummary(appPolicy({ apps: { x: { show: "list", sound: false, count: false } } }, "x"))).toBe("List only · no sound");
    expect(appSummary(appPolicy({ apps: { x: { allow: false } } }, "x"))).toBe("Off");
  });

  test("an app not allowed is dropped, not even listed; List only never shows a banner; Stays never expires", () => {
    const { store } = quietStore();
    store.setSettings({ apps: { "im.riot.Riot": { allow: false }, "dev.dashi.calendar": { show: "list" }, "org.app.stays": { show: "stays" } } });
    expect(store.notify(input())).toBeGreaterThan(0);
    store.notify(input({ desktopEntry: "dev.dashi.calendar", appName: "Calendar" }));
    store.notify(input({ desktopEntry: "org.app.stays", appName: "Stays" }));
    const { history, banners, live } = store.getSnapshot();
    expect(history.map((entry) => entry.appName)).toEqual(["Calendar", "Stays"]);
    expect(banners.map((entry) => entry.appName)).toEqual(["Stays"]);
    expect(live.find((entry) => entry.appName === "Stays")?.expireTimeout).toBe(0);
  });

  test("Focus holds banners and sounds back, but for urgent ones and the apps it lets through", () => {
    const { store, events } = quietStore();
    store.setSettings({ letThrough: ["dev.dashi.calendar"] });
    store.setDoNotDisturb(true);
    store.notify(input());
    store.notify(input({ desktopEntry: "dev.dashi.calendar", appName: "Calendar" }));
    store.notify(input({ appName: "Battery", desktopEntry: "", urgency: "critical" }));
    expect(store.getSnapshot().banners.map((entry) => entry.appName)).toEqual(["Calendar", "Battery"]);
    expect(events.filter((event) => event.type === "sound").map((event) => (event.type === "sound" ? event.notification.appName : ""))).toEqual([
      "Calendar",
      "Battery",
    ]);
    expect(store.getSnapshot().apps.map((app) => app.key)).toEqual(["Battery", "dev.dashi.calendar", "im.riot.Riot"]);
  });

  test("a sound only when its app's choice says so and it asks for one", () => {
    const { store, events } = quietStore();
    store.setSettings({ apps: { "im.riot.Riot": { sound: false } } });
    store.notify(input());
    store.notify(input({ desktopEntry: "org.other", sound: { silent: true } }));
    expect(events.some((event) => event.type === "sound")).toBe(false);
    expect(soundFor({ name: "bell" }, (path) => path.endsWith("bell.oga"))).toBe("/usr/share/sounds/freedesktop/stereo/bell.oga");
    expect(soundFor(undefined, (path) => path.endsWith("message-new-instant.oga"))).toBe("/usr/share/sounds/freedesktop/stereo/message-new-instant.oga");
    expect(soundFor({ file: "/tmp/a.wav" }, () => true)).toBe("/tmp/a.wav");
  });

  test("previews: Never hides them; Unlocked hides them while locked", () => {
    expect(hidesPreview(undefined, true)).toBe(false);
    expect(hidesPreview({ preview: "never" }, false)).toBe(true);
    expect(hidesPreview({ preview: "unlocked" }, false)).toBe(false);
    const { store } = quietStore();
    store.setSettings({ preview: "unlocked" });
    store.setLocked(true);
    expect(store.getSnapshot().hidePreviews).toBe(true);
  });
});

describe("inline reply", () => {
  test("advertised, parsed, and sent back as NotificationReplied", () => {
    expect(CAPABILITIES).toContain("inline-reply");
    expect(CAPABILITIES).toContain("sound");
    const { store, events } = quietStore();
    expect(notificationsInterface(store).signals).toMatchObject({ NotificationReplied: "us" });
    const hints = new Map([["x-kde-reply-placeholder-text", new Variant("s", "Reply to Ana")]]);
    const { input: parsed } = parseNotify(["Element", 0, "", "Ana", "Hi", ["inline-reply", "Reply"], hints, -1]);
    expect(parsed.replyPlaceholder).toBe("Reply to Ana");
    const id = store.notify(parsed);
    expect(store.reply(id, "  ")).toBe(false);
    expect(store.reply(id, "On its way")).toBe(true);
    expect(events).toContainEqual({ type: "replied", id, text: "On its way" });
    expect(store.getSnapshot().live).toEqual([]);
  });
});

describe("pictures", () => {
  test("image-data is read, made small and written as a PNG", () => {
    const data = new Uint8Array(600 * 2 * 3).fill(200);
    const picture = readPicture([600, 2, 1800, false, 8, 3, data]);
    expect(picture?.channels).toBe(3);
    expect(readPicture([600, 2, 100, false, 8, 3, data])).toBeNull();
    expect(readPicture([600, 2, 1800, false, 16, 3, data])).toBeNull();
    const small = shrink(picture as NonNullable<typeof picture>);
    expect([small.width, small.height]).toEqual([256, 1]);
    const png = encodePng(small.width, small.height, small.rgba);
    expect([...png.slice(1, 4)]).toEqual([80, 78, 71]);
  });

  test("a hint with pixels is handed to the server to save", () => {
    const hints = new Map([["image-data", new Variant("(iiibiiay)", [1, 1, 4, true, 8, 4, new Uint8Array([1, 2, 3, 4])])]]);
    expect(parseNotify(["App", 0, "", "S", "", [], hints, -1]).picture?.width).toBe(1);
  });
});

describe("the list kept for seven days", () => {
  test("written without actions or ids, read back closed and pruned", () => {
    const now = 10 * KEEP_DAYS_MS;
    const { store } = quietStore();
    store.notify(input({ actions: [{ key: "default", label: "" }] }));
    const { history, apps } = store.getSnapshot();
    const text = keptText(
      history.map((entry) => ({ ...entry, time: now - 1000 })),
      apps,
      now,
    );
    expect(text).not.toContain("actions");
    const back = readKept(text, now);
    expect(back.history[0]?.closed?.time).toBe(now - 1000);
    expect(back.history[0]?.actions).toEqual([]);
    expect(readKept(text, now + KEEP_DAYS_MS).history).toEqual([]);
    expect(readKept("not json", now)).toEqual({ history: [], apps: [] });
    const restored = new NotificationStore({ schedule: () => () => {} });
    restored.restore(back.history, back.apps);
    const id = restored.notify(input());
    expect(restored.getSnapshot().history.map((entry) => entry.id)).toEqual([1, id]);
    expect(id).toBe(2);
  });
});

describe("Focus on a schedule", () => {
  test("the window may run past midnight", () => {
    const window = focusWindow({ scheduled: true });
    expect(window).toEqual({ from: 22 * 60, to: 7 * 60 });
    const at = (hour: number) => new Date(2026, 11, 11, hour, 30);
    expect(windowEnd(window as NonNullable<typeof window>, at(23))).toBe(new Date(2026, 11, 12, 7, 0).getTime());
    expect(windowEnd(window as NonNullable<typeof window>, at(3))).toBe(new Date(2026, 11, 11, 7, 0).getTime());
    expect(windowEnd(window as NonNullable<typeof window>, at(12))).toBeNull();
    expect(focusWindow({ scheduled: false })).toBeNull();
  });

  test("Focus turns on as the window starts, until its end; turned off inside, it stays off", () => {
    const flags = new FlagsStore(null);
    let now = new Date(2026, 11, 11, 21, 59);
    let tick = () => {};
    const stop = keepFocusSchedule(flags, () => ({ scheduled: true }), {
      now: () => now,
      every: (fn) => {
        tick = fn;
        return () => {};
      },
    });
    expect(flags.getSnapshot().dnd).toBe(false);
    now = new Date(2026, 11, 11, 22, 0);
    tick();
    expect(flags.getSnapshot()).toMatchObject({ dnd: true, dndFor: "schedule", dndUntil: new Date(2026, 11, 12, 7, 0).getTime() });
    flags.set({ dnd: false });
    now = new Date(2026, 11, 11, 23, 0);
    tick();
    expect(flags.getSnapshot().dnd).toBe(false);
    stop();
  });
});

describe("the Dock's counts", () => {
  test("an app's count hides when its choice says so; its progress still shows", () => {
    const badges = new DockBadges();
    badges.update({
      body: [
        "application://im.riot.Riot.desktop",
        new Map([
          ["count", new Variant("x", 3n)],
          ["progress", new Variant("d", 0.5)],
        ]),
      ],
      sender: ":1.2",
    });
    badges.hideCounts(countsOff({ apps: { "im.riot.Riot": { count: false } } }));
    expect(badges.getSnapshot().get("im.riot.Riot")).toEqual({ progress: 0.5 });
    badges.hideCounts(new Set());
    expect(badges.getSnapshot().get("im.riot.Riot")).toEqual({ count: 3, progress: 0.5 });
  });
});
