import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chooseGpu, readCards } from "../src/gpu/index.ts";

/** A /sys/class/drm with these cards: whether each draws, and its connectors. */
function drm(cards: Record<string, { draws: boolean; connectors: Record<string, string> }>): string {
  const root = mkdtempSync(join(tmpdir(), "drm-"));
  for (const [name, { draws, connectors }] of Object.entries(cards)) {
    mkdirSync(join(root, name, "device", "drm", name), { recursive: true });
    if (draws) mkdirSync(join(root, name, "device", "drm", `renderD12${name.at(-1)}`));
    for (const [connector, status] of Object.entries(connectors)) {
      mkdirSync(join(root, `${name}-${connector}`));
      writeFileSync(join(root, `${name}-${connector}`, "status"), `${status}\n`);
    }
  }
  return root;
}

const chosen = (root: string): string | undefined => chooseGpu(readCards(root))?.card.name;

test("On Apple silicon the GPU is chosen, not the card with the screen: that one can't draw", () => {
  const screen = (status: string) => drm({ card0: { draws: true, connectors: {} }, card1: { draws: false, connectors: { "HDMI-A-1": status } } });
  expect(chosen(screen("connected"))).toBe("card0");
  expect(chosen(screen("disconnected"))).toBe("card0");
});

test("A laptop's panel still wins over a GPU that shows nothing, and a card alone is used even if it can't draw", () => {
  const laptop = drm({ card0: { draws: true, connectors: { "DP-1": "disconnected" } }, card1: { draws: true, connectors: { "eDP-1": "connected" } } });
  expect(chosen(laptop)).toBe("card1");
  expect(chosen(drm({ card0: { draws: false, connectors: { "Virtual-1": "connected" } } }))).toBe("card0");
});
