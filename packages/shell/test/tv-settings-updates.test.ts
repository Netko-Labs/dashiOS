/** The TV's Settings › Updates (docs/tv/design.md, "Settings"; decisions.md D1762): what waits, when it looked, and Look now. */

import { expect, test } from "bun:test";
import { agoWords, UpdatesPart } from "../src/television/lib/settings/updates.ts";
import { settle } from "./support/time.ts";

const NOW = 1_800_000_000_000;

function updates(last: { checkedAt: number | null; apps: number; system: number }, finds?: { apps: number; system: number }) {
  const check = {
    last,
    recount: async () => {
      if (finds) check.last = { checkedAt: NOW, ...finds };
    },
  };
  const part = new UpdatesPart({ check, now: () => NOW });
  const line = (id: string) => part.lines().find((each) => each.id === id);
  return { part, line };
}

test("when it looked, in words", () => {
  const ago = [5_000, 60_000, 5 * 60_000, 3 * 3_600_000, 2 * 86_400_000].map((ms) => agoWords(NOW - ms, NOW));
  expect(ago).toEqual(["just now", "1 minute ago", "5 minutes ago", "3 hours ago", "2 days ago"]);
});

test("what waits, or that nothing does, or that it hasn't looked", () => {
  expect(updates({ checkedAt: null, apps: 0, system: 0 }).line("updates")).toMatchObject({ words: "Not looked yet", acts: false });
  expect(updates({ checkedAt: NOW - 3_600_000, apps: 0, system: 0 }).line("updates")).toMatchObject({ words: "Up to date", note: "Looked 1 hour ago" });
  expect(updates({ checkedAt: NOW, apps: 1, system: 0 }).line("updates")?.words).toBe("An app update is ready");
  expect(updates({ checkedAt: NOW, apps: 3, system: 4 }).line("updates")?.words).toBe("3 app updates and a system update are ready");
});

test("Look now looks, says so while it does, and says when it couldn't", async () => {
  const found = updates({ checkedAt: null, apps: 0, system: 0 }, { apps: 2, system: 0 });
  found.part.step("updates-look");
  expect(found.line("updates-look")?.words).toBe("Looking…");
  await settle();
  expect(found.line("updates")).toMatchObject({ words: "2 app updates are ready", note: "Looked just now" });
  expect(found.line("updates-look")?.words).toBe("");
  const offline = updates({ checkedAt: NOW - 86_400_000, apps: 0, system: 0 });
  offline.part.step("updates-look");
  await settle();
  expect(offline.line("updates-look")?.words).toBe("Couldn't look: try again later");
});
