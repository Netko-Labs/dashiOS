/**
 * "Your turn" never pushes the bar's items into "…" (D1221): where the bar has room it is the chip as built; where it
 * hasn't, the short form (the paused glyph, "Your turn", Done); where even that won't fit, the paused glyph and Done.
 * The extras (the VM's keyboard, fan and weather) and the status items keep their places. Measured as the bar
 * measures its other items: each form's width as the host lays it out, here told by `resize` events.
 */

import { expect, test } from "bun:test";
import { type NativeEvent, type NativeTransport, render, View } from "@mirinjs/metal";
import type { Turn } from "../src/agents/index.ts";
import { turnSlots } from "../src/menubar/lib/menubar-pill-slots.tsx";
import { StatusSide, type StatusSlot } from "../src/menubar/lib/menubar-status.tsx";
import { settle } from "./support/time.ts";

interface Node {
  props?: Record<string, unknown>;
  children?: (Node | string)[];
}

const REASON = "choose where the tram map goes";
const turn: Turn = { agent: 1, who: { name: "Claude Code", detail: "", claims: null, remote: false }, reason: REASON };
/** The chip's forms as the host would lay them out, and the other items' widths. */
const CHIP = { full: 420, short: 150, done: 90 } as const;
const OTHERS = [
  { key: "agent-mark", width: 44, goes: null },
  { key: "extra:keyboard", width: 30, goes: 0, extra: true },
  { key: "extra:fan", width: 30, goes: 1, extra: true },
  { key: "extra:weather", width: 50, goes: 2, extra: true },
  { key: "battery", width: 38, goes: null },
  { key: "clock", width: 120, goes: null },
] as const;
/** Every item and the row's gap after it (4), the chip aside. */
const REST = OTHERS.reduce((sum, item) => sum + item.width + 4, 0);

const slots = (): StatusSlot[] => [
  ...turnSlots({ sources: { turns: { subscribe: () => () => {}, getSnapshot: () => [turn], done() {}, show() {} } }, turns: [turn] }),
  ...OTHERS.map((item) => ({ ...item, node: <View testID={`item:${item.key}`} /> })),
];

const nodes = (node: Node | string): Node[] => (typeof node === "string" ? [] : [node, ...(node.children ?? []).flatMap(nodes)]);

/** The bar's status side in `room`, laid out as the host would until it settles: which form the chip wears, and what went into "…". */
async function bar(room: number): Promise<{ form: keyof typeof CHIP; hidden: string[]; more: boolean }> {
  const trees: string[] = [];
  const listeners: ((event: NativeEvent) => void)[] = [];
  const transport: NativeTransport = {
    send: (tree) => void trees.push(tree),
    onEvent: (listener) => listeners.push(listener),
    onClose() {},
    simulate() {},
    close() {},
  };
  let hidden: readonly string[] = [];
  const root = render(
    <StatusSide slots={slots()} room={room} areaOpen={false} moreOpen={false} onMore={() => {}} onHidden={(now) => (hidden = now)} />,
    transport,
  );
  await settle();
  const drawn = () => nodes(JSON.parse(trees.at(-1) ?? "{}") as Node);
  // The words it draws (its label says the whole turn in every form, for a screen reader).
  const formOf = (): keyof typeof CHIP => {
    const chip = drawn().find((node) => node.props?.id === root.nodeId("status-slot:turn:1"));
    const words = chip ? nodes(chip).flatMap((node) => (node.children ?? []).filter((child) => typeof child === "string")) : [];
    return words.includes(REASON) ? "full" : words.includes("Your turn") ? "short" : "done";
  };
  // The host tells each item's width as drawn; the bar answers with what fits; again, until nothing changes.
  for (let round = 0; round < 8; round++) {
    const before = trees.at(-1);
    for (const [key, width] of [["turn:1", CHIP[formOf()]] as const, ...OTHERS.map((item) => [item.key, item.width] as const)]) {
      const nodeId = root.nodeId(`status-slot:${key}`);
      if (nodeId === undefined) continue;
      for (const listener of listeners) listener({ type: "resize", nodeId, bounds: { x: 0, y: 0, width, height: 22 } });
    }
    await settle();
    if (trees.at(-1) === before) break;
  }
  const result = { form: formOf(), hidden: [...hidden], more: root.nodeId("status-more") !== undefined };
  root.unmount();
  return result;
}

test("with room, the chip as built: what is asked too, and nothing in “…”", async () => {
  expect(await bar(REST + CHIP.full + 4)).toEqual({ form: "full", hidden: [], more: false });
});

test("crowded, the short form: the paused glyph, “Your turn” and Done; the extras keep their places", async () => {
  expect(await bar(REST + CHIP.short + 4)).toEqual({ form: "short", hidden: [], more: false });
  expect(await bar(REST + CHIP.full + 3)).toEqual({ form: "short", hidden: [], more: false });
});

test("more crowded still, the paused glyph and Done alone; still nothing in “…”", async () => {
  expect(await bar(REST + CHIP.done + 4)).toEqual({ form: "done", hidden: [], more: false });
  expect(await bar(REST + CHIP.short + 3)).toEqual({ form: "done", hidden: [], more: false });
});

test("only past the narrowest form do the extras go, the newest first, as they always did", async () => {
  const fit = await bar(REST + CHIP.done + 3);
  expect(fit.form).toBe("done");
  expect(fit.hidden.length).toBeGreaterThan(0);
  expect(fit.hidden).not.toContain("battery");
  expect(fit.more).toBe(true);
});
