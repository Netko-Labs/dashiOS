import { expect, test } from "bun:test";

import { WINDOW_LIGHTS } from "@dashios/ui";
import { BEGIN, dashiBlock, END, syncGtkCss, withBlock } from "../src/appearance/lib/gtk-css.ts";
import { glyphSvg, growth, SHAPES } from "../src/appearance/lib/gtk-shapes.ts";
import { gtk3Pictures } from "../src/appearance/lib/gtk3-rules.ts";

test("a file a crash zero-filled gets its NUL bytes dropped, not kept forever", () => {
  const broken = `${"\0".repeat(64)}\n\n${BEGIN}\nold\n${END}\n`;
  const fixed = withBlock(broken, `${BEGIN}\nnew\n${END}`);
  expect(fixed).not.toContain("\0");
  expect(fixed).toBe(`${BEGIN}\nnew\n${END}\n`);
});

test("the person's own CSS stays, before Dashi's block", () => {
  expect(withBlock("window { color: red; }\n", `${BEGIN}\nx\n${END}`)).toBe(`window { color: red; }\n\n${BEGIN}\nx\n${END}\n`);
});

// M4, D1192 (and D840, D858), D1280, D1450: GTK's own window shapes are the compositor's: asleep in ink straight on
// the header bar (no pebble), the one reached lit in red, peach or green in each mode's tone under its white glyph,
// faint without focus. GTK 4's block carries both modes (the dark ones under its media query); GTK 3's the mode in force.
const picturesIn = (rule: string): string[] => [...rule.matchAll(/base64,([A-Za-z0-9+/=]+)/g)].map((match) => Buffer.from(match[1] ?? "", "base64").toString());

test("GTK 4's block paints each mode's shapes, Dark's under the dark media query", () => {
  const block = dashiBlock(4, { dark: false, radius: 12, accent: null });
  const [day, night] = block.split("@media (prefers-color-scheme: dark)").slice(-2);
  for (const lights of [WINDOW_LIGHTS.light, WINDOW_LIGHTS.dark]) {
    const part = (lights === WINDOW_LIGHTS.light ? day : night) ?? "";
    const line = (start: string) => part.split("\n").find((text) => text.trim().startsWith(start) && text.includes("background-color")) ?? "";
    expect(part).not.toContain("windowcontrols { background-image");
    expect(part).toContain(`windowcontrols > button > image { background-color: ${lights.rest}; }`);
    expect(part).toContain(`windowcontrols > button:backdrop > image { background-color: ${lights.inactive}; }`);
    const reached = (control: string) => line(`windowcontrols > button.${control}:hover > image`);
    expect(reached("close")).toContain(`background-color: ${lights.close};`);
    expect(reached("minimize")).toContain(`background-color: ${lights.minimize};`);
    expect(reached("maximize")).toContain(`background-color: ${lights.zoom};`);
    expect(picturesIn(reached("close"))).toEqual([glyphSvg("close", lights.glyph) ?? ""]);
    expect(picturesIn(reached("maximize"))).toEqual([glyphSvg("maximize", lights.glyph) ?? ""]);
    expect(picturesIn(reached("minimize"))).toEqual([]);
  }
  // The mode doesn't change GTK 4's text: the file answers Dark Mode itself.
  expect(dashiBlock(4, { dark: true, radius: 12, accent: null })).toBe(block);
});

test("GTK 4's shapes sit straight on the header bar, their centres 20, 40 and 60 in as comp's (D1450)", () => {
  const block = dashiBlock(4, { dark: false, radius: 12, accent: null });
  const rule = (selector: string) => block.slice(block.indexOf(`${selector} {`)).split("}")[0] ?? "";
  const px = (text: string, property: string) => (new RegExp(`\\b${property}: ([-0-9 px.]+);`).exec(text)?.[1] ?? "").split(" ").map(Number.parseFloat);
  const controls = rule("windowcontrols");
  expect(controls).toContain("background: none;");
  const [slot = 0] = px(rule("windowcontrols > button"), "min-width");
  const [reach = 0] = px(rule("windowcontrols > button"), "padding");
  const [first = 0] = px(rule("windowcontrols > button:first-child"), "margin-left");
  const [lead = 0] = px(rule("windowcontrols.start"), "margin-left");
  const wide = slot + 2 * reach;
  // The header bar's content starts 6 in.
  expect([0, 1, 2].map((n) => 6 + lead + first + n * wide + wide / 2)).toEqual([20, 40, 60]);
});

test("GTK 4's reached shape grows to whole pixels, about the 1.18 comp grows it (D1451)", () => {
  const block = dashiBlock(4, { dark: false, radius: 12, accent: null });
  for (const control of ["close", "minimize", "maximize"] as const) {
    expect(block).toContain(`windowcontrols > button.${control}:hover > image { transform: scale(${Number(growth(control).toFixed(4))}); }`);
  }
  expect(block).toContain("windowcontrols > button.close:hover > image { transform: scale(1.1667); }");
});

test("GTK 3's block paints the mode in force: no pebble, each lit shape its glyph", () => {
  for (const dark of [false, true]) {
    const mode = dark ? "dark" : "light";
    const lights = WINDOW_LIGHTS[mode];
    const block = dashiBlock(3, { dark, radius: 12, accent: null });
    expect(block).not.toContain("pebble");
    expect(block).not.toContain("box.left");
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

test("GTK 3's shapes sit 20 px apart from 20 px in: the buttons' margins and borders", () => {
  const block = dashiBlock(3, { dark: false, radius: 12, accent: null });
  expect(block).toContain("headerbar button.titlebutton.close { margin-left: 7px; }");
  expect(block).toContain("  margin: 0 -1px 0 0;");
  // The header bar's padding 6, close from 7, each button's border 1, the theme's spacing 6, -1 after each.
  const [headerbar, lead, border, spacing, trailing] = [6, 7, 1, 6, -1];
  const [close = 0, minimize = 0] = [SHAPES.close.width, SHAPES.minimize.width].map((width) => width + 2 * border);
  expect(headerbar + lead + close / 2).toBe(20);
  expect(headerbar + lead + close + trailing + spacing + minimize / 2).toBe(40);
});

test("GTK 3's pictures are comp's glyphs, written once beside its gtk.css", () => {
  const pictures = gtk3Pictures();
  expect(Object.keys(pictures).sort()).toEqual(["light", "dark"].flatMap((mode) => [`close-${mode}.svg`, `maximize-${mode}.svg`]).sort());
  expect(pictures["close-dark.svg"]).toBe(glyphSvg("close", WINDOW_LIGHTS.dark.glyph) ?? "");

  const written = new Map<string, string>();
  const files = { read: (path: string) => written.get(path) ?? null, write: (path: string, text: string) => void written.set(path, text) };
  const paths = { 4: "/home/alexk/.config/gtk-4.0/gtk.css", 3: "/home/alexk/.config/gtk-3.0/gtk.css" } as const;
  const first = syncGtkCss({ dark: false, radius: 12, accent: null }, paths, files);
  expect(first).toContain("/home/alexk/.config/gtk-3.0/dashi/close-light.svg");
  expect(first).toContain("/home/alexk/.config/gtk-3.0/dashi/close-dark.svg");
  expect(first.filter((path) => path.includes("gtk-4.0/dashi"))).toEqual([]);
  expect(syncGtkCss({ dark: false, radius: 12, accent: null }, paths, files)).toEqual([]);
});
