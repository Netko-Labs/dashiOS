/**
 * The launcher beside its Mochi frame (desktop-launcher-*; design.html LA-1, RA-2; decisions.md D1030): rows 9 round
 * inside the panel's 4 of padding, every name SemiBold, an answer Bold, and "esc" at the field's end while nothing is
 * typed.
 */

import { afterEach, expect, test } from "bun:test";
import { RADIUS, WEIGHT } from "@dashios/ui";
import { PANEL } from "../src/launcher/lib/measures.ts";
import { app, mount, unmountLauncher } from "./launcher-harness.tsx";
import { fakeClockEachTest } from "./support/time.ts";

fakeClockEachTest();
afterEach(unmountLauncher);

interface Node {
  id?: string;
  props?: Record<string, unknown>;
  [key: string]: unknown;
}

/** Every node of the host's tree, depth first. */
function nodes(tree: string): Node[] {
  const out: Node[] = [];
  const walk = (at: unknown): void => {
    if (!at || typeof at !== "object") return;
    if (Array.isArray(at)) return void at.forEach(walk);
    out.push(at as Node);
    for (const value of Object.values(at)) walk(value);
  };
  walk(JSON.parse(tree));
  return out;
}

const prop = (node: Node | undefined, key: string): unknown => node?.[key] ?? node?.props?.[key];

const TEAS = ["Tea Alpha", "Tea Bravo"].map(app);

test("a row is 9 round inside the panel's 4: the corners nest in its 14 (RA-2)", async () => {
  const launcher = await mount({ entries: TEAS });
  await launcher.type("tea");
  const row = nodes(launcher.tree()).find((node) => (node.id ?? node.props?.id) === launcher.node("launcher:row:entry:app.tea-alpha"));
  expect(prop(row, "cornerRadius")).toBe(RADIUS.panelRow);
  expect(RADIUS.panelRow + PANEL.padding).toBeLessThanOrEqual(PANEL.radius);
});

test("a row's name is SemiBold, as the frame sets it", async () => {
  const launcher = await mount({ entries: TEAS });
  await launcher.type("tea");
  const name = nodes(launcher.tree()).find((node) => node.type === "text" && JSON.stringify(node.children) === '["Tea Alpha"]');
  expect(prop(name, "weight")).toBe(WEIGHT.semibold);
});

test("an answer is Bold over the names", async () => {
  const launcher = await mount({ entries: TEAS });
  await launcher.type("2+3");
  const bold = nodes(launcher.tree()).filter((node) => node.type === "text" && prop(node, "weight") === WEIGHT.bold);
  expect(bold.map((node) => JSON.stringify(node.children)).join(" ")).toContain("5");
});

test("esc shows at the field's end while nothing is typed, and goes once words are", async () => {
  const launcher = await mount({ entries: TEAS });
  expect(launcher.has("launcher:esc")).toBe(true);
  await launcher.type("tea");
  expect(launcher.has("launcher:esc")).toBe(false);
  await launcher.type("");
  expect(launcher.has("launcher:esc")).toBe(true);
});
