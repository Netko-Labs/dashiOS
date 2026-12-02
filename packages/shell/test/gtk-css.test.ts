import { expect, test } from "bun:test";

import { WINDOW_LIGHTS } from "@dashi/ui";
import { BEGIN, dashiBlock, END, withBlock } from "../src/appearance/lib/gtk-css.ts";

test("a file a crash zero-filled gets its NUL bytes dropped, not kept forever", () => {
  const broken = `${"\0".repeat(64)}\n\n${BEGIN}\nold\n${END}\n`;
  const fixed = withBlock(broken, `${BEGIN}\nnew\n${END}`);
  expect(fixed).not.toContain("\0");
  expect(fixed).toBe(`${BEGIN}\nnew\n${END}\n`);
});

test("the person's own CSS stays, before Dashi's block", () => {
  expect(withBlock("window { color: red; }\n", `${BEGIN}\nx\n${END}`)).toBe(`window { color: red; }\n\n${BEGIN}\nx\n${END}\n`);
});

// M4, D1192 (and D840, D858): GTK's own window shapes are the compositor's: asleep in ink inside one pebble, the one
// reached lit in red, peach or green in each mode's tone, faint without focus. GTK 4's block carries both modes (the
// dark ones under its media query); GTK 3's the mode in force.
test("GTK 4's block paints each mode's shapes, Dark's under the dark media query", () => {
  const block = dashiBlock(4, { dark: false, radius: 12, accent: null });
  const [day, night] = block.split("@media (prefers-color-scheme: dark)").slice(-2);
  for (const lights of [WINDOW_LIGHTS.light, WINDOW_LIGHTS.dark]) {
    const part = lights === WINDOW_LIGHTS.light ? day : night;
    expect(part).toContain(`windowcontrols { background-color: ${lights.pebble}; box-shadow: inset 0 0 0 1px ${lights.edge}; }`);
    expect(part).toContain(`windowcontrols > button > image { background-color: ${lights.rest}; }`);
    expect(part).toContain(`button.close:hover > image { background-color: ${lights.close}; }`);
    expect(part).toContain(`button.minimize:hover > image { background-color: ${lights.minimize}; }`);
    expect(part).toContain(`button.maximize:hover > image { background-color: ${lights.zoom}; }`);
    expect(part).toContain(`window:backdrop windowcontrols > button > image { background-color: ${lights.inactive}; }`);
  }
  // The mode doesn't change GTK 4's text: the file answers Dark Mode itself.
  expect(dashiBlock(4, { dark: true, radius: 12, accent: null })).toBe(block);
});

test("GTK 3's block paints the mode in force", () => {
  for (const dark of [false, true]) {
    const lights = WINDOW_LIGHTS[dark ? "dark" : "light"];
    const block = dashiBlock(3, { dark, radius: 12, accent: null });
    expect(block).toContain(
      `headerbar button.titlebutton.close { min-width: 12px; min-height: 12px; border-radius: 7px; background-image: none; background-color: ${lights.rest}; }`,
    );
    expect(block).toContain(
      `headerbar button.titlebutton.close:hover { background-image: none; background-color: ${lights.close}; border-color: ${lights.close}; }`,
    );
    expect(block).toContain(`background-color: ${lights.inactive}; border-color: transparent; }`);
  }
});
