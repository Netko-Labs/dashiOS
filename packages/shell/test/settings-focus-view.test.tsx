import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Appearance, DARK_CONTROLS, darkColors, GLASS, LIGHT_CONTROLS, lightColors, toneOf } from "@dashi/ui";
import { type NativeEvent, type NativeTransport, render } from "@mirinjs/metal";
import type { PaneContext } from "../src/settings-app/context.ts";
import { SettingsStore } from "../src/settings-app/store.ts";
import { SettingsWindow } from "../src/settings-app/view.tsx";
import { FlagsStore } from "../src/shared/control-center/flags.ts";
import { FIRST_PANE, Nav, PANES, paneColour, SIDEBAR_PANES } from "../src/shared/settings/panes.ts";
import { settle } from "./support/time.ts";

// The Settings window and the keyboard (KB-1, KB-2): its ring is Control
// Center's purple in both modes, and its sidebar is one Tab stop whose
// arrows choose the pane.

const dir = mkdtempSync(join(tmpdir(), "dashi-settings-focus-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

interface Node {
  type: string;
  props: Record<string, unknown>;
  children?: unknown[];
}
const isNode = (child: unknown): child is Node => typeof child === "object" && child !== null && "props" in child;

function find(node: Node, id: string): Node | undefined {
  if (node.props.id === id) return node;
  return (node.children ?? []).map((child) => (isNode(child) ? find(child, id) : undefined)).find(Boolean);
}

/** Every focusable view under `node`, with the ring it draws (the nearest `focusRingColor` up; null is Metal's blue). */
function stops(node: Node, ring: unknown = null, out: { id: string; ring: unknown }[] = []): { id: string; ring: unknown }[] {
  const own = node.props.focusRingColor ?? ring;
  if (node.props.focusable === true) out.push({ id: String(node.props.id), ring: own });
  for (const child of node.children ?? []) if (isNode(child)) stops(child, own, out);
  return out;
}

async function mount(dark: boolean) {
  const trees: string[] = [];
  const listeners: ((event: NativeEvent) => void)[] = [];
  const transport: NativeTransport = {
    send: (tree) => trees.push(tree),
    onEvent: (listener) => listeners.push(listener),
    onClose() {},
    simulate() {},
    close() {},
  };
  const settings = new SettingsStore(join(dir, `settings-${Math.random()}.json`));
  const ctx = { settings, flags: new FlagsStore(null), services: {} } as unknown as PaneContext;
  const nav = new Nav();
  const root = render(
    <Appearance dark={dark}>
      <SettingsWindow ctx={ctx} nav={nav} />
    </Appearance>,
    transport,
  );
  await settle();
  const tree = (): Node => JSON.parse(trees.at(-1) ?? "{}") as Node;
  const id = (testID: string): string => root.nodeId(testID) ?? "";
  return { root, nav, tree, id };
}

test("Settings rings every control in Control Center's purple, Light and Dark (KB-2)", async () => {
  for (const [dark, colors] of [
    [false, LIGHT_CONTROLS],
    [true, DARK_CONTROLS],
  ] as const) {
    const view = await mount(dark);
    const window = find(view.tree(), view.id("settings-window"));
    expect(window?.props.focusRingColor).toBe(colors.focus);
    // The window paints no ground: its sidebar is thick glass (here its twin, the host not saying glass) and its pane opaque (D813).
    expect(window?.props.background).toBeUndefined();
    expect(find(view.tree(), view.id("settings-sidebar"))?.props.background).toBe(GLASS.levels.thick[dark ? "dark" : "light"].solid);
    const all = stops(view.tree());
    expect(all.length).toBeGreaterThan(PANES.length - 1);
    expect(all.filter((stop) => stop.ring !== colors.focus)).toEqual([]);
    view.root.unmount();
  }
});

test("the sidebar is one focus group that selects as the arrows move, holding every pane", async () => {
  const view = await mount(false);
  const group = find(view.tree(), view.id("settings-sidebar-panes"));
  expect(group?.props).toMatchObject({ focusGroup: true, selectsOnFocus: true });
  const rows = stops(group as Node).map((stop) => stop.id);
  const listed = SIDEBAR_PANES.filter((pane) => !pane.optional).map((pane) => view.id(`sidebar:${pane.id}`));
  expect(rows).toEqual(listed);
  // No other group sits between a row and the sidebar's: ↓ crosses from one run of panes to the next.
  const nested = (node: Node, inside: boolean): boolean =>
    (inside && node.props.focusGroup === true) || (node.children ?? []).some((child) => isNode(child) && nested(child, true));
  expect((group?.children ?? []).some((child) => isNode(child) && nested(child, true))).toBe(false);
  view.root.unmount();
});

test("the chosen pane is the chosen row: the accent's wash under the text by day, its deep tone under white by night (CO-9, SE-2)", async () => {
  for (const [dark, colors] of [
    [false, lightColors],
    [true, darkColors],
  ] as const) {
    const view = await mount(dark);
    const chosen = find(view.tree(), view.id(`sidebar:${FIRST_PANE}`));
    expect(chosen?.props.background).toBe(colors.selectionWash);
    const words = JSON.stringify(chosen);
    expect(words).toContain(`"color":"${colors.onSelection}"`);
    // Its tile stays as it is, its pane's colour (SE-18), not the "on" fill (SE-2); the chosen row's bar comes first.
    const bar = view.id(`sidebar:${FIRST_PANE}:bar`);
    const knob = (chosen?.children ?? []).filter(isNode).find((child) => child.props.id !== bar);
    expect(knob?.props.background).toBe(toneOf(paneColour(FIRST_PANE), dark).tile);
    view.root.unmount();
  }
  expect(darkColors.onSelection).toBe("#FFFFFF");
});

test("the chosen pane says so with a shape: a bar by day in the accent's ink, a tick by day and by night (CO-9, D1105)", async () => {
  for (const [dark, colors] of [
    [false, lightColors],
    [true, darkColors],
  ] as const) {
    const view = await mount(dark);
    const bar = find(view.tree(), view.id(`sidebar:${FIRST_PANE}:bar`));
    // By night the deep tone says it alone: no bar.
    if (dark) expect(bar).toBeUndefined();
    else expect(bar?.props.background).toBe(colors.accentInk);
    const tick = find(view.tree(), view.id(`sidebar:${FIRST_PANE}:tick`));
    expect(JSON.stringify(tick)).toContain(`"color":"${dark ? colors.onSelection : colors.accentInk}"`);
    view.root.unmount();
  }
});
