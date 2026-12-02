/**
 * An app's bar menu can mark a row that destroys (D1004, after D879 left the bar's app menus out): the app-menus
 * protocol takes `destructive`, the bar's entry carries it, and the dropdown draws it in red's ink at rest and white on
 * the accent when lit, as the frames draw Move to Trash. Files', Preview's, Notes' and Calendar's rows say so.
 */

import { expect, test } from "bun:test";
import { darkColors, lightColors } from "@dashi/ui";
import { buildMenu } from "../src/menus/model.ts";
import type { MenuContext } from "../src/menus/types.ts";
import { parseMenus, parseRow } from "../src/shared/app-menus/protocol.ts";

const files = {
  id: 7,
  appId: "dev.dashi.files",
  title: "Files",
  pid: 9,
  focused: true,
  state: "normal" as const,
  frame: { x: 300, y: 200, width: 800, height: 600 },
  titleBar: 0,
};

test("the protocol keeps a row's destructive, refuses one that isn't a boolean, and leaves it out when false", () => {
  expect(parseRow({ id: "trash", label: "Move to Trash", destructive: true }, "row")).toMatchObject({ kind: "item", destructive: true });
  expect(parseRow({ id: "trash", label: "Move to Trash", destructive: false }, "row")).not.toHaveProperty("destructive");
  expect(parseRow({ id: "trash", label: "Move to Trash", destructive: "yes" }, "row")).toHaveProperty("error");
});

test("the bar's entry for an app's row carries it", () => {
  const menus = parseMenus([
    {
      id: "file",
      items: [
        { id: "new", label: "New Window" },
        { id: "trash", label: "Move to Trash", destructive: true },
      ],
    },
  ]);
  if ("error" in menus) throw new Error(menus.error);
  const context: MenuContext = { appName: "Files", windows: [files], focused: files, canLaunch: true, canOpenHelp: false, app: { pid: 9, menus } };
  const entries = buildMenu("app:file", context);
  const trash = entries.find((entry) => entry.kind === "item" && entry.label === "Move to Trash");
  const fresh = entries.find((entry) => entry.kind === "item" && entry.label === "New Window");
  expect(trash).toMatchObject({ destructive: true });
  expect(fresh).not.toHaveProperty("destructive");
  // The red it is drawn in: red's ink by day and by night (CO-7).
  expect([lightColors.error, darkColors.error]).toEqual(["#BC0021", "#FF3163"]);
});
