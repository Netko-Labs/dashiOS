/**
 * The launcher's rows (D1133): every row shows its key (❖1–❖9 at rest, ↩ on the chosen one, a row's own key), the
 * row under the pointer is a wash and never the chosen fill, "App" is never written, what follows the names starts on
 * one column, and an empty launcher lists what is open now (the agents, then the windows by their app's name).
 */

import { expect, test } from "bun:test";
import { lightColors } from "@dashios/ui";
import { type NativeTransport, render } from "@mirinjs/metal";
import type { LauncherWindow } from "../src/launcher/lib/items.ts";
import { detailColumn, textWidth } from "../src/launcher/lib/row-column.ts";
import { ResultRow } from "../src/launcher/lib/row-view.tsx";
import { buildSections } from "../src/launcher/lib/rows.ts";
import type { Row } from "../src/launcher/row-model.ts";
import { app, list } from "./support/launcher-fixtures.ts";
import { settle } from "./support/time.ts";

interface Node {
  props?: Record<string, unknown>;
  children?: Node[];
}
const all = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(all)];
const window = (id: number, appName: string, title: string, extra: Partial<LauncherWindow> = {}): LauncherWindow => ({
  id,
  address: `dashi://window/w${id}`,
  title,
  appName,
  entryId: `app.${appName.toLowerCase()}`,
  state: "normal",
  icon: `/${appName}.svg`,
  ...extra,
});

test("an empty launcher lists what is open now, by app, then Recent without the apps already listed", () => {
  const windows = [window(4, "Terminal", "~"), window(5, "Calendar", "Dec 2026", { desktop: "Desktop 2" }), window(6, "Notes", "Notes")];
  const sections = buildSections(list({ windows, recent: [app("Terminal"), app("Calculator"), app("Notes")] }));
  expect(sections.map((section) => [section.id, section.title])).toEqual([
    ["now", "Open now"],
    ["recent", "Recent"],
  ]);
  expect(sections[0]?.rows.map((row) => [row.title, row.detail])).toEqual([
    ["Terminal", "~"],
    ["Calendar", "Dec 2026 · Desktop 2"],
    // The title only says the app again: no detail.
    ["Notes", undefined],
  ]);
  expect(sections[1]?.rows.map((row) => row.title)).toEqual(["Calculator", "All apps"]);
  // Nothing open: Recent alone, as before.
  expect(buildSections(list({ recent: [app("Calculator")] })).map((section) => section.id)).toEqual(["recent"]);
});

test("one column for what follows the names: the widest name's, capped; a lone detail has none", () => {
  const row = (title: string, detail?: string): Row => ({
    id: title,
    title,
    ...(detail ? { detail } : {}),
    kind: "",
    icon: { none: true },
    action: { kind: "all-apps" },
  });
  expect(textWidth("System Settings", 13)).toBeGreaterThan(textWidth("Notes", 13));
  const column = detailColumn([row("Remote agent", "Taking a screenshot"), row("System Settings", "all your settings"), row("Notes")], 13, 220);
  expect(column).toBe(Math.ceil(textWidth("System Settings", 13)));
  expect(detailColumn([row("A very long application name indeed", "x"), row("B", "y")], 13, 120)).toBe(120);
  expect(detailColumn([row("Notes", "one")], 13, 220)).toBeUndefined();
});

async function drawn(props: Parameters<typeof ResultRow>[0]) {
  const transport: NativeTransport = { send() {}, onEvent() {}, onClose() {}, simulate() {}, close() {} };
  const root = render(<ResultRow {...props} />, transport);
  await settle();
  const tree = root.lastTree() ?? "null";
  const nodes = all(JSON.parse(tree) as Node);
  const byTest = (id: string) => nodes.find((node) => node.props?.id === root.nodeId(id));
  const result = { tree, row: byTest(`launcher:row:${props.row.id}`), key: byTest(`launcher:key:${props.row.id}`) };
  root.unmount();
  return result;
}

test("a row's end: its key at rest, ↩ when chosen, its own key first; never “App”", async () => {
  const calculator: Row = { id: "recent:app.calculator", title: "Calculator", kind: "App", icon: { none: true }, action: { kind: "all-apps" } };
  const atRest = await drawn({ row: calculator, selected: false, onPress() {}, keys: "❖3" });
  expect(atRest.key).toBeDefined();
  expect(atRest.tree).toContain('"3"');
  expect(atRest.tree).not.toContain('"App"');
  const chosen = await drawn({ row: calculator, selected: true, onPress() {}, keys: "❖3" });
  expect(chosen.tree).not.toContain('"3"');
  const web: Row = { ...calculator, id: "fallback:web", title: "Search the Web", kind: "Quicklink", shortcut: "❖↩" };
  const own = await drawn({ row: web, selected: false, onPress() {}, keys: "❖2" });
  expect(own.tree).not.toContain('"2"');
  // Past the ninth a row has no key: its kind, unless the icon says it.
  expect((await drawn({ row: { ...calculator, kind: "Folder" }, selected: false, onPress() {} })).tree).toContain('"Folder"');
});

test("the pointer's row is a neutral wash; the chosen row is the chosen fill; the column holds the name's room", async () => {
  const row: Row = { id: "recent:app.notes", title: "Notes", detail: "3 notes", kind: "App", icon: { none: true }, action: { kind: "all-apps" } };
  const atRest = await drawn({ row, selected: false, onPress() {}, column: 120 });
  expect(atRest.row?.props?.hoverBackground).toBe(lightColors.button);
  expect(atRest.row?.props?.background).toBeUndefined();
  expect(atRest.tree).toContain('"minWidth":120');
  const chosen = await drawn({ row, selected: true, onPress() {} });
  expect(chosen.row?.props?.background).toBe(lightColors.selectionWash);
  expect(chosen.row?.props?.hoverBackground).toBeUndefined();
});
