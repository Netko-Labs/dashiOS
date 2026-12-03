import { expect, test } from "bun:test";

import { WINDOW_LIGHTS } from "@dashi/ui";
import { BEGIN, dashiBlock, END, syncGtkCss, withBlock } from "../src/appearance/lib/gtk-css.ts";
import { glyphSvg, pebbleSvg } from "../src/appearance/lib/gtk-shapes.ts";
import { gtk3Pictures } from "../src/appearance/lib/gtk3-rules.ts";
import { halfThere } from "../src/appearance/lib/gtk4-rules.ts";

test("a file a crash zero-filled gets its NUL bytes dropped, not kept forever", () => {
  const broken = `${"\0".repeat(64)}\n\n${BEGIN}\nold\n${END}\n`;
  const fixed = withBlock(broken, `${BEGIN}\nnew\n${END}`);
  expect(fixed).not.toContain("\0");
  expect(fixed).toBe(`${BEGIN}\nnew\n${END}\n`);
});

test("the person's own CSS stays, before Dashi's block", () => {
  expect(withBlock("window { color: red; }\n", `${BEGIN}\nx\n${END}`)).toBe(`window { color: red; }\n\n${BEGIN}\nx\n${END}\n`);
});

// M4, D1192 (and D840, D858), D1280: GTK's own window shapes are the compositor's: asleep in ink inside one pebble, the
// one reached lit in red, peach or green in each mode's tone under its white glyph, faint in a half pebble without
// focus. GTK 4's block carries both modes (the dark ones under its media query); GTK 3's the mode in force.
const glyphIn = (rule: string): string | null => {
  const data = /base64,([A-Za-z0-9+/=]+)/.exec(rule)?.[1];
  return data === undefined ? null : Buffer.from(data, "base64").toString();
};

test("GTK 4's block paints each mode's shapes, Dark's under the dark media query", () => {
  const block = dashiBlock(4, { dark: false, radius: 12, accent: null });
  const [day, night] = block.split("@media (prefers-color-scheme: dark)").slice(-2);
  for (const lights of [WINDOW_LIGHTS.light, WINDOW_LIGHTS.dark]) {
    const part = (lights === WINDOW_LIGHTS.light ? day : night) ?? "";
    expect(part).toContain(`windowcontrols > button { background-color: ${lights.pebble}; border-color: ${lights.edge}; }`);
    expect(part).toContain(`windowcontrols > button:backdrop { background-color: ${halfThere(lights.pebble)}; }`);
    expect(part).toContain(`windowcontrols > button > image { background-color: ${lights.rest}; }`);
    expect(part).toContain(`windowcontrols > button:backdrop > image { background-color: ${lights.inactive}; }`);
    const reached = (control: string) => part.split("\n").find((line) => line.includes(`button.${control}:hover > image`)) ?? "";
    expect(reached("close")).toContain(`background-color: ${lights.close};`);
    expect(reached("minimize")).toContain(`background-color: ${lights.minimize};`);
    expect(reached("maximize")).toContain(`background-color: ${lights.zoom};`);
    expect(glyphIn(reached("close"))).toBe(glyphSvg("close", lights.glyph));
    expect(glyphIn(reached("maximize"))).toBe(glyphSvg("maximize", lights.glyph));
    expect(glyphIn(reached("minimize"))).toBeNull();
  }
  // The mode doesn't change GTK 4's text: the file answers Dark Mode itself.
  expect(dashiBlock(4, { dark: true, radius: 12, accent: null })).toBe(block);
});

test("GTK 4's buttons are comp's pebble, 64 x 22 whatever the header bar's height, the shapes 20 apart from 12 in", () => {
  const block = dashiBlock(4, { dark: false, radius: 12, accent: null });
  const rule = (selector: string) => block.slice(block.indexOf(`${selector} {`)).split("}")[0] ?? "";
  const px = (text: string, property: string) => (new RegExp(`${property}: ([0-9 px.]+);`).exec(text)?.[1] ?? "").split(" ").map(Number.parseFloat);
  const button = rule("windowcontrols > button");
  const [slot] = px(button, "min-width");
  const [inner] = px(button, "min-height");
  const [padY = 0, padX = 0] = px(button, "padding");
  const [edge = 0] = px(button, "border-width");
  const [first] = px(rule("windowcontrols > button:first-child"), "padding-left");
  const [last] = px(rule("windowcontrols > button:last-child"), "padding-right");
  const widths = [edge + (first ?? 0) + (slot ?? 0) + padX, padX + (slot ?? 0) + padX, padX + (slot ?? 0) + (last ?? 0) + edge];
  expect(widths.reduce((a, b) => a + b)).toBe(64);
  expect(2 * edge + 2 * padY + (inner ?? 0)).toBe(22);
  // Each shape is centred in its button: 12, 32 and 52 from the pebble's start (comp: 20, 40, 60 from 8).
  const centres = [edge + (first ?? 0) + (slot ?? 0) / 2, (widths[0] ?? 0) + 10, (widths[0] ?? 0) + (widths[1] ?? 0) + padX + (slot ?? 0) / 2];
  expect(centres).toEqual([12, 32, 52]);
  expect(block).toContain("windowcontrols.start { margin-left: 2px; }");
});

test("a pebble behind a window not in front is half there", () => {
  expect(halfThere("#FFFFFFD9")).toBe("#FFFFFF6C");
  expect(halfThere("#1F1F23E6")).toBe("#1F1F2373");
  expect(halfThere("#62657C")).toBe("#62657C7F");
});

test("GTK 3's block paints the mode in force: the pebble a picture in the buttons' box, each lit shape its glyph", () => {
  for (const dark of [false, true]) {
    const mode = dark ? "dark" : "light";
    const lights = WINDOW_LIGHTS[mode];
    const block = dashiBlock(3, { dark, radius: 12, accent: null });
    expect(block).toContain(
      `headerbar > box.left { background-image: url("dashi/pebble-${mode}.svg"); background-size: 64px 22px; background-position: 2px center; background-repeat: no-repeat; }`,
    );
    expect(block).toContain(`headerbar > box.left:backdrop { background-image: url("dashi/pebble-${mode}-behind.svg"); }`);
    expect(block).toContain(
      `headerbar button.titlebutton.close { min-width: 12px; min-height: 12px; border-radius: 7px; background-image: none; background-color: ${lights.rest}; }`,
    );
    expect(block).toContain(
      `headerbar button.titlebutton.close:hover { background-image: url("dashi/close-${mode}.svg"); background-color: ${lights.close}; border-color: ${lights.close}; }`,
    );
    expect(block).toContain(
      `headerbar button.titlebutton.maximize:hover { background-image: url("dashi/maximize-${mode}.svg"); background-color: ${lights.zoom}; border-color: ${lights.zoom}; }`,
    );
    expect(block).toContain(`headerbar button.titlebutton.minimize:hover { background-image: none; background-color: ${lights.minimize};`);
    expect(block).toContain(`background-color: ${lights.inactive}; border-color: transparent; }`);
  }
});

test("GTK 3's pictures are comp's pebble and glyphs, written once beside its gtk.css", () => {
  const pictures = gtk3Pictures();
  expect(Object.keys(pictures).sort()).toEqual(
    ["light", "dark"].flatMap((mode) => [`close-${mode}.svg`, `maximize-${mode}.svg`, `pebble-${mode}-behind.svg`, `pebble-${mode}.svg`]).sort(),
  );
  expect(pictures["pebble-light.svg"]).toBe(pebbleSvg(WINDOW_LIGHTS.light.pebble, WINDOW_LIGHTS.light.edge, false));
  expect(pictures["pebble-light.svg"]).toContain('width="256" height="88" viewBox="0 0 64 22"');
  expect(pictures["pebble-light.svg"]).toContain('rx="11" fill="#FFFFFF" fill-opacity="0.85"');
  expect(pictures["pebble-light-behind.svg"]).toContain('fill="#FFFFFF" fill-opacity="0.43"');
  expect(pictures["pebble-dark.svg"]).toContain('stroke="#FFFFFF" stroke-opacity="0.1"');
  expect(pictures["close-dark.svg"]).toBe(glyphSvg("close", WINDOW_LIGHTS.dark.glyph) ?? "");

  const written = new Map<string, string>();
  const files = { read: (path: string) => written.get(path) ?? null, write: (path: string, text: string) => void written.set(path, text) };
  const paths = { 4: "/home/alexk/.config/gtk-4.0/gtk.css", 3: "/home/alexk/.config/gtk-3.0/gtk.css" } as const;
  const first = syncGtkCss({ dark: false, radius: 12, accent: null }, paths, files);
  expect(first).toContain("/home/alexk/.config/gtk-3.0/dashi/pebble-light.svg");
  expect(first).toContain("/home/alexk/.config/gtk-3.0/dashi/close-dark.svg");
  expect(first.filter((path) => path.includes("gtk-4.0/dashi"))).toEqual([]);
  expect(syncGtkCss({ dark: false, radius: 12, accent: null }, paths, files)).toEqual([]);
});
