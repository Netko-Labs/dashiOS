/**
 * The agents' "Your turn" (D1130): no banner over the work. A chip in the menu bar against the agents' mark (the
 * paused glyph, "Your turn", what is asked, Done in pink's deep tone under white), the window waited on ringed in
 * attention's pink by the compositor (`window-rings`) until Done, Done counted only from the person's own hands,
 * and the mark pink with how many wait.
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Appearance, darkColors, lightColors, RISTRETTO } from "@dashios/ui";
import { type NativeTransport, render } from "@mirinjs/metal";
import { createTurns, ringsFor, TURN_RING } from "../src/agent-sheets/lib/turns.ts";
import type { Turn } from "../src/agents/index.ts";
import { TURN_CHIP, TurnChip, turnLabel } from "../src/menubar/lib/turn-chip.tsx";
import { settle } from "./support/time.ts";

interface Node {
  props?: Record<string, unknown>;
  children?: (Node | string)[];
}

const all = (node: Node | string): Node[] => (typeof node === "string" ? [] : [node, ...(node.children ?? []).flatMap(all)]);
const fake = (): NativeTransport & { trees: string[] } => {
  const trees: string[] = [];
  return { trees, send: (tree) => void trees.push(tree), onEvent() {}, onClose() {}, simulate() {}, close() {} };
};
const repo = join(import.meta.dir, "../../..");
const turn = (agent: number, window?: number): Turn => ({
  agent,
  who: { name: "Claude Code", detail: "", claims: null, remote: false },
  reason: "choose where the tram map goes",
  ...(window === undefined ? {} : { window }),
});

test("the chip: the card's ground ringed in attention's pink, the paused glyph, what is asked, Done pink's deep tone under white", async () => {
  for (const dark of [false, true]) {
    const host = fake();
    const root = render(
      <Appearance dark={dark}>
        <TurnChip turn={turn(1)} onDone={() => {}} onShow={() => {}} />
      </Appearance>,
      host,
    );
    await settle();
    const nodes = all(JSON.parse(host.trees.at(-1) ?? "{}") as Node);
    const byTest = (id: string) => nodes.find((node) => node.props?.id === root.nodeId(id));
    const colors = dark ? darkColors : lightColors;
    expect(byTest("turn-chip")?.props).toMatchObject({ height: TURN_CHIP.height, borderWidth: TURN_CHIP.ring, borderColor: colors.attentionMark });
    const drawn = (host.trees.at(-1) ?? "").toLowerCase();
    expect(drawn).toContain("your turn");
    expect(drawn).toContain("choose where the tram map goes");
    // Done: pink's deep tone under white in both modes (CO-14: never black on colour by night).
    expect(byTest("turn-chip-done")?.props?.background).toBe(RISTRETTO.pink.deep.words);
    expect(drawn).toContain('"color":"#ffffff"');
    expect(byTest("turn-chip-words")).toBeDefined();
    root.unmount();
  }
  expect(turnLabel(turn(1))).toBe("Your turn: choose where the tram map goes. Done");
});

test("a turn rings its window until Done, and Done counts only from the person's own hands", async () => {
  const sent: { window: number; color: string; width: number }[][] = [];
  let person = false;
  const turns = createTurns(
    async () => ({ person: person ? 100 : null, agent: null }),
    async ({ rings }) => void sent.push(rings),
  );
  const waiting = turns.start(turn(1, 7), undefined);
  expect(sent.at(-1)).toEqual([{ window: 7, color: TURN_RING.color, width: TURN_RING.width }]);
  // An agent's press (or nobody's) is ignored: the turn still waits, its window still ringed.
  turns.done(1, "dashi.menubar");
  await settle();
  expect(sent.at(-1)).toEqual([{ window: 7, color: TURN_RING.color, width: TURN_RING.width }]);
  person = true;
  turns.done(1, "dashi.menubar");
  expect(await waiting).toBe(true);
  expect(sent.at(-1)).toEqual([]);
});

test("a turn taken down (its agent gave up, or stopped) unrings its window and says no", async () => {
  const sent: number[][] = [];
  const turns = createTurns(
    async () => ({ person: 100, agent: null }),
    async ({ rings }) => void sent.push(rings.map((ring) => ring.window)),
  );
  const controller = new AbortController();
  const first = turns.start(turn(1, 7), controller.signal);
  const second = turns.start(turn(2, 9), undefined);
  expect(sent.at(-1)).toEqual([7, 9]);
  controller.abort();
  expect(await first).toBe(false);
  expect(sent.at(-1)).toEqual([9]);
  turns.endAll();
  expect(await second).toBe(false);
  expect(sent.at(-1)).toEqual([]);
  // A window handed over twice is ringed once; a turn without a window rings nothing.
  expect(ringsFor([7, undefined, 7]).map((ring) => ring.window)).toEqual([7]);
});

test("the ring is pink's deep tone, a colour of Ristretto's that holds on white and on black alike", () => {
  expect(TURN_RING.color).toBe(RISTRETTO.pink.deep.words);
  expect(TURN_RING.width).toBeGreaterThanOrEqual(2);
});

test("window-rings is the compositor's, documented, and nothing lays a pill over the work any more", () => {
  const table = readFileSync(join(repo, "crates/dashi-comp/src/ipc/table.rs"), "utf8");
  const doc = readFileSync(join(repo, "docs/compositor-ipc.md"), "utf8");
  expect(table).toContain(`("window-rings", typed!(chrome::window_rings))`);
  expect(doc).toContain("| `window-rings` |");
  const sheets = readFileSync(join(repo, "packages/shell/src/agent-sheets/agent-sheets.tsx"), "utf8");
  expect(sheets).not.toContain('spawnShellHost({\n          title: "Your turn"');
});

test("each form keeps Done and the press that brings the window forward; only the words go (D1221)", async () => {
  const words = (node: Node): string[] => all(node).flatMap((each) => (each.children ?? []).filter((child): child is string => typeof child === "string"));
  for (const [form, said] of [
    ["full", ["Your turn", "choose where the tram map goes", "Done"]],
    ["short", ["Your turn", "Done"]],
    ["done", ["Done"]],
  ] as const) {
    const host = fake();
    const root = render(<TurnChip turn={turn(1)} form={form} onDone={() => {}} onShow={() => {}} />, host);
    await settle();
    const tree = JSON.parse(host.trees.at(-1) ?? "{}") as Node;
    expect(words(tree)).toEqual([...said]);
    const ids = all(tree).map((node) => node.props?.id);
    expect(ids).toContain(root.nodeId("turn-chip-done"));
    expect(ids).toContain(root.nodeId("turn-chip-words"));
    root.unmount();
  }
});
