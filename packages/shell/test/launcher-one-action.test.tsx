import { afterEach, expect, test } from "bun:test";
import { mount, unmountLauncher } from "./launcher-harness.tsx";

// The launcher's action list for a row with one action (v10 menus, 9; D1736): a right-click on the
// answer, or ❖K, opens its list in place, as for two or more: "Copy ↩", and Return copies it.

afterEach(unmountLauncher);

test("a right-click on an answer opens its one action, Copy, and Return copies the answer", async () => {
  const copied: string[] = [];
  const launcher = await mount(
    {
      entries: [],
      copy: async (text) => {
        copied.push(text);
        return true;
      },
    },
    ["answer", "verb:copy"],
  );
  await launcher.type("12 * 34.5");
  expect(launcher.rows().ids).toContain("answer");
  await launcher.emit({ type: "contextmenu", nodeId: launcher.node("launcher:row:answer"), x: 1, y: 1 });
  expect(launcher.has("launcher:chip")).toBe(true);
  expect(launcher.rows()).toEqual({ ids: ["verb:copy"], selected: "verb:copy" });
  expect(launcher.tree()).toContain("Copy");
  await launcher.enter();
  expect(copied).toEqual(["414"]);
  expect(launcher.has("launcher:chip")).toBe(false);
});
