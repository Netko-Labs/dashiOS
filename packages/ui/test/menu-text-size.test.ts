import { expect, test } from "bun:test";
import { MENU, menuHeight, popUpOrigin, rowTop } from "../src/index.ts";

// A menu's rows grow with the text size (MenuRow draws a 26 row at 39 at Largest), so the heights that place it
// and decide when it scrolls grow with them; a separator stays a hairline (desktop.md, "Regressions").

const ten = Array.from({ length: 10 }, () => "item" as const);

test("a menu's height counts its rows at the text size", () => {
  expect(menuHeight(ten)).toBe(10 * MENU.row + 12);
  expect(menuHeight(ten, 1.5)).toBe(402);
  expect(menuHeight(["item", "separator", "item"], 1.5)).toBe(2 * 39 + MENU.separator + 12);
  expect(rowTop(["item", "separator", "item"], 2, 1.5)).toBe(MENU.padding + MENU.edge + 39 + MENU.separator);
});

test("a pop-up button's chosen row lands on the button at the text size", () => {
  const button = { x: 100, y: 200, width: 120, height: 39 };
  const at = popUpOrigin(button, ["item", "item", "item"], 2, 1.5);
  // The chosen row's top is its place below the menu's, and the row centres on the button.
  expect(at.y + rowTop(["item", "item", "item"], 2, 1.5)).toBe(button.y);
});
