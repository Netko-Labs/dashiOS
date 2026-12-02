/**
 * The agents' "Your turn" (NO-6, D1007): a 560 × 96 pill of regular glass at the top centre, ringed in attention's
 * pink with a pink dot (an agent that waits on the person asks, CO-15), Done the primary; while one shows, the
 * banners' lane starts a gap under it, and comes back up when it goes.
 */

import { expect, test } from "bun:test";
import { Appearance, darkColors, lightColors, SHADOW_REACH } from "@dashi/ui";
import { type NativeHostOptions, type NativeTransport, render } from "@mirinjs/metal";
import { TURN, TURN_FOOT, TURN_HIT, TurnBanner } from "../src/agent-sheets/lib/turn-banner.tsx";
import { BannerStack } from "../src/notifications/stack.tsx";
import { NotificationStore } from "../src/notifications/store.ts";
import { settle } from "./support/time.ts";

interface Node {
  props?: Record<string, unknown>;
  children?: Node[];
}

const all = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(all)];
const fake = (): NativeTransport & { trees: string[] } => {
  const trees: string[] = [];
  return { trees, send: (tree) => void trees.push(tree), onEvent() {}, onClose() {}, simulate() {}, close() {} };
};

test("the pill: 560 × 96 as drawn, a pill, ringed in attention's pink, its dot pink, Done the primary", async () => {
  for (const dark of [false, true]) {
    const host = fake();
    const turn = { agent: 1, who: { name: "Claude Code", detail: "", claims: null, remote: false }, reason: "sign in to the bank" };
    const root = render(
      <Appearance dark={dark}>
        <TurnBanner turn={turn} onDone={() => {}} />
      </Appearance>,
      host,
    );
    await settle();
    const nodes = all(JSON.parse(host.trees.at(-1) ?? "{}") as Node);
    const byTest = (id: string) => nodes.find((node) => node.props?.id === root.nodeId(id));
    const pink = (dark ? darkColors : lightColors).attentionMark;
    expect(byTest("turn-pill")?.props).toMatchObject({ width: 560, height: 96, cornerRadius: 48, borderWidth: 2, borderColor: pink });
    expect(byTest("turn-dot")?.props?.background).toBe(pink);
    expect(JSON.stringify(nodes)).toContain("Your turn: sign in to the bank");
    expect(byTest("turn-done")).toBeDefined();
    root.unmount();
  }
  // The pill hangs under the surface's top, and the surface keeps the xl shadow's reach under it, so no edge cuts it.
  expect(TURN_FOOT).toBe(TURN.pill.top + TURN.pill.height);
  expect(TURN.height - TURN_FOOT).toBe(SHADOW_REACH.xl.below);
  // It takes the pointer on the pill only (input-region), centred in its surface, its shadow's room left to the windows.
  expect(TURN_HIT).toEqual({ x: SHADOW_REACH.xl.side, y: TURN.pill.top, width: 560, height: 96 });
});

test("the banners' lane starts under the pill while it shows, and comes back up when it goes", async () => {
  const store = new NotificationStore({ schedule: () => () => {} });
  const surfaces: NativeHostOptions[] = [];
  const stack = new BannerStack(
    store,
    (options) => {
      surfaces.push(options);
      return fake();
    },
    0,
  );
  stack.start();
  store.notify({
    appName: "Mail",
    appIcon: "",
    summary: "Alex Kim",
    body: "Lunch?",
    actions: [],
    urgency: "normal",
    expireTimeout: -1,
    imagePath: "",
    desktopEntry: "",
    category: "",
    transient: false,
    resident: false,
  });
  await settle();
  const top = () => {
    const surface = surfaces.at(-1)?.surface;
    const margin = surface && "margin" in surface ? surface.margin : undefined;
    return typeof margin === "object" ? (margin.top ?? 0) : -1;
  };
  expect(top()).toBe(0);
  stack.lift(TURN_FOOT);
  await settle();
  // A banner gap under the pill's foot, less the banner's own shadow room above its panel.
  expect(top()).toBe(TURN_FOOT + 8 - 12);
  stack.lift(0);
  await settle();
  expect(top()).toBe(0);
  stack.close();
});
