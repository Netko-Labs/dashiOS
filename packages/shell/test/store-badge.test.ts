/**
 * The Store's count on its key (design.html DK-3: the Store's "3" in the Mochi frames; decisions.md D1032): how many
 * updates wait (software/waiting.ts), set by the daily look and at start from what it last found, looked at again
 * quietly when the Store's last window closes, and filed as the shell's own word under any word of the app's own
 * (dock/badges.ts).
 */

import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DockBadges } from "../src/dock/badges.ts";
import type { NotifyInput } from "../src/notifications/types.ts";
import type { FlatpakUpdate } from "../src/shared/software/types.ts";
import { UpdateCheck, updatesKey } from "../src/software/update-check.ts";
import { SOFTWARE_ID, UpdatesWaiting, waitingCount, whenStoreCloses } from "../src/software/waiting.ts";

const update = (id: string): FlatpakUpdate =>
  ({ id, name: id, version: "2", branch: "stable", arch: "x86_64", origin: "flathub", installation: "user", downloadSize: null }) as FlatpakUpdate;

function rig(apps: () => FlatpakUpdate[], system: () => number, statePath: string | null = null) {
  const posted: NotifyInput[] = [];
  const waiting = new UpdatesWaiting();
  const check = new UpdateCheck({
    software: {
      hasFlatpak: true,
      hasPackageKit: true,
      flatpakUpdates: async () => apps(),
      systemUpdates: async () => ({ updates: Array.from({ length: system() }, (_, at) => ({ name: `p${at}` })) as never, restartCauses: [] }),
    },
    notifications: { notify: (input: NotifyInput) => posted.push(input), onEvent: () => () => {} } as never,
    open: () => {},
    statePath,
    now: () => 1_000_000,
    setTimer: () => () => {},
    waiting,
  });
  return { check, posted, waiting };
}

test("every app update counts one and the system's update one, as the notice says them", () => {
  expect(waitingCount(0, 0)).toBe(0);
  expect(waitingCount(3, 0)).toBe(3);
  expect(waitingCount(2, 40)).toBe(3);
  expect(waitingCount(0, 1)).toBe(1);
});

test("the count is told only when it changes", () => {
  const waiting = new UpdatesWaiting();
  let heard = 0;
  waiting.subscribe(() => heard++);
  waiting.set(2, 4);
  waiting.set(3, 0);
  expect(heard).toBe(1);
  expect(waiting.getSnapshot()).toBe(3);
});

test("at start the Store's key says what the last look found, before any new look", () => {
  const statePath = join(mkdtempSync(join(tmpdir(), "dashi-store-badge-")), "software-check.json");
  writeFileSync(statePath, JSON.stringify({ checkedAt: 999_000, told: updatesKey([update("org.a"), update("org.b")], 7) }));
  const { check, waiting } = rig(
    () => [],
    () => 0,
    statePath,
  );
  check.start();
  expect(waiting.getSnapshot()).toBe(3);
  check.stop();
});

test("a look sets the count; looking again as the Store closes tells nothing and keeps the count true", async () => {
  let apps = [update("org.a"), update("org.b"), update("org.c")];
  let system = 0;
  const { check, posted, waiting } = rig(
    () => apps,
    () => system,
  );
  await check.look();
  expect(waiting.getSnapshot()).toBe(3);
  expect(posted).toHaveLength(1);
  // Two were updated in the Store, and a system update came: the count follows, and no notice comes after the Store.
  apps = [update("org.c")];
  system = 4;
  await check.recount();
  expect(waiting.getSnapshot()).toBe(2);
  expect(posted).toHaveLength(1);
  // What the recount found counts as told: the next daily look says nothing about it again.
  await check.look();
  expect(posted).toHaveLength(1);
});

test("the Store's last window closing runs the recount, once each time", () => {
  let windows: { appId: string }[] = [{ appId: SOFTWARE_ID }, { appId: "dev.dashi.files" }];
  const listeners: Array<() => void> = [];
  const list = {
    getSnapshot: () => windows,
    subscribe: (listener: () => void) => {
      listeners.push(listener);
      return () => {};
    },
  };
  let ran = 0;
  whenStoreCloses(list, () => ran++);
  const change = (next: { appId: string }[]) => {
    windows = next;
    for (const listener of listeners) listener();
  };
  change([{ appId: SOFTWARE_ID }]);
  expect(ran).toBe(0);
  change([{ appId: "dev.dashi.files" }]);
  expect(ran).toBe(1);
  change([]);
  expect(ran).toBe(1);
  change([{ appId: SOFTWARE_ID }]);
  change([]);
  expect(ran).toBe(2);
});

test("the shell's own word shows under the app's own, and comes back when the app leaves the bus", () => {
  const badges = new DockBadges();
  badges.own(SOFTWARE_ID, { count: 3 });
  expect(badges.getSnapshot().get(SOFTWARE_ID)).toEqual({ count: 3 });
  // The app says its own number: it wins while it is there.
  const props = new Map<string, unknown>([["count", 5n]]);
  badges.update({ body: [`application://${SOFTWARE_ID}.desktop`, props], sender: ":1.42" });
  expect(badges.getSnapshot().get(SOFTWARE_ID)).toEqual({ count: 5 });
  badges.gone(":1.42");
  expect(badges.getSnapshot().get(SOFTWARE_ID)).toEqual({ count: 3 });
  // Nothing waits: the key says nothing.
  badges.own(SOFTWARE_ID, { count: 0 });
  expect(badges.getSnapshot().has(SOFTWARE_ID)).toBe(false);
});
