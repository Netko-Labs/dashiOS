import { expect, test } from "bun:test";
import { passingRightClicks } from "../src/dock/lib/beneath.ts";
import { MenuController } from "../src/menus/controller.ts";
import type { MenuContext } from "../src/menus/types.ts";

// With a menu open, the popover covers the Dock: a right click on it closes the menu and goes on to the Dock's
// host, at the same place on its surface, so the icon there opens its menu in one click (D1703).

function setUp() {
  const surfaces = { opened: 0, closed: 0 };
  const controller = new MenuController({
    context: async (appName) => ({ appName }) as MenuContext,
    openSurface: () => {
      surfaces.opened++;
      return { close: () => void surfaces.closed++ };
    },
  });
  const played: Array<{ x: number; y: number }> = [];
  const host = { simulate: (command: { kind: string; x?: number; y?: number }) => void played.push({ x: command.x ?? -1, y: command.y ?? -1 }) };
  // The floating Dock: a surface 120 tall standing 8 over the screen's foot.
  const stop = passingRightClicks(controller, "DP-2", 120, 8)(host);
  return { controller, surfaces, played, stop };
}

test("a right click on the popover over the Dock closes the menu and plays the click on the Dock", async () => {
  const { controller, surfaces, played } = setUp();
  await controller.openDockMenu(400, [], "Files", "DP-2");
  expect(surfaces.opened).toBe(1);
  // 40 px over the screen's foot is 88 px down the Dock's surface.
  controller.passRightClick("DP-2", 400, 40);
  expect(surfaces.closed).toBe(1);
  expect(played).toEqual([{ x: 400, y: 88 }]);
  // The Dock opens the next icon's menu: the bar keeps naming the app it named, though the Dock saw no app focused.
  await controller.openDockMenu(500, [], "Desktop", "DP-2");
  expect(controller.getSnapshot().appName).toBe("Files");
});

test("a right click above the Dock, on another screen, or once the Dock is gone only closes the menu", async () => {
  const { controller, played, stop } = setUp();
  controller.passRightClick("DP-2", 400, 600);
  controller.passRightClick("HDMI-1", 400, 40);
  stop();
  controller.passRightClick("DP-2", 400, 40);
  expect(played).toEqual([]);
});
