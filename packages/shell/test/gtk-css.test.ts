import { expect, test } from "bun:test";

import { WINDOW_LIGHTS } from "@dashi/ui";
import { BEGIN, dashiBlock, END, syncGtkCss, withBlock } from "../src/appearance/lib/gtk-css.ts";
import { glyphSvg, pebbleParts, SHAPES } from "../src/appearance/lib/gtk-shapes.ts";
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

// M4, D1192 (and D840, D858), D1280: GTK's own window shapes are the compositor's: asleep in ink inside one pebble, the
// one reached lit in red, peach or green in each mode's tone under its white glyph, faint in a half pebble without
// focus. GTK 4's block carries both modes (the dark ones under its media query); GTK 3's the mode in force.
const picturesIn = (rule: string): string[] => [...rule.matchAll(/base64,([A-Za-z0-9+/=]+)/g)].map((match) => Buffer.from(match[1] ?? "", "base64").toString());

test("GTK 4's block paints each mode's shapes, Dark's under the dark media query", () => {
  const block = dashiBlock(4, { dark: false, radius: 12, accent: null });
  const [day, night] = block.split("@media (prefers-color-scheme: dark)").slice(-2);
  for (const lights of [WINDOW_LIGHTS.light, WINDOW_LIGHTS.dark]) {
    const part = (lights === WINDOW_LIGHTS.light ? day : night) ?? "";
    const line = (start: string) => part.split("\n").find((text) => text.trim().startsWith(start)) ?? "";
    // The pebble: its body and its cap, whole in front, half there behind.
    for (const [selector, behind] of [
      ["windowcontrols { background-image:", false],
      ["windowcontrols:backdrop { background-image:", true],
    ] as const) {
      const { body, cap } = pebbleParts(lights.pebble, lights.edge, behind, 12);
      expect(picturesIn(line(selector))).toEqual([body, cap]);
    }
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

test("GTK 4's pebble is comp's, 64 x 22 from 8 px in whatever the header bar's height, as wide as the buttons there are", () => {
  const block = dashiBlock(4, { dark: false, radius: 12, accent: null });
  const rule = (selector: string) => block.slice(block.indexOf(`${selector} {`)).split("}")[0] ?? "";
  const px = (text: string, property: string) => (new RegExp(`\\b${property}: ([-0-9 px.]+);`).exec(text)?.[1] ?? "").split(" ").map(Number.parseFloat);
  const controls = rule("windowcontrols");
  expect(controls).toContain("background-position: left center, right center;");
  expect(controls).toContain("background-size: 128px 22px, 12px 22px;");
  expect(controls).toContain("background-clip: content-box, padding-box;");
  const [, cap = 0] = px(controls, "padding");
  const button = rule("windowcontrols > button");
  const [slot = 0] = px(button, "min-width");
  const [reach = 0] = px(button, "padding");
  const [first = 0] = px(rule("windowcontrols > button:first-child"), "margin-left");
  const [last = 0] = px(rule("windowcontrols > button:last-child"), "margin-right");
  const wide = slot + 2 * reach;
  // n buttons: the body's width runs to the last button's end; the cap is the padding after it.
  const pebble = (n: number) => first + n * wide + last + cap;
  expect([pebble(3), pebble(2), pebble(1)]).toEqual([64, 44, 24]);
  // The shapes' centres sit 12 from the pebble's ends and 20 apart (comp: 20, 40, 60 from its start at 8).
  expect(first + wide / 2).toBe(12);
  expect(pebble(3) - (first + 2 * wide + wide / 2)).toBe(12);
  expect(block).toContain("windowcontrols.start { margin-left: 2px; }");
  // Where the cap meets the body: 20, 40 or 60 from the window's edge (the controls start 8 in), whole pixels at 1.25 to 2.
  expect([1, 2, 3].map((n) => 8 + pebble(n) - cap)).toEqual([20, 40, 60]);
});

test("GTK 3's block paints the mode in force: the pebble two pictures in the buttons' box, each lit shape its glyph", () => {
  for (const dark of [false, true]) {
    const mode = dark ? "dark" : "light";
    const lights = WINDOW_LIGHTS[mode];
    const block = dashiBlock(3, { dark, radius: 12, accent: null });
    expect(block).toContain(`  background-image: url("dashi/pebble-${mode}-body.svg"), url("dashi/pebble-${mode}-cap.svg");`);
    expect(block).toContain(
      `headerbar > box.left:backdrop { background-image: url("dashi/pebble-${mode}-body-behind.svg"), url("dashi/pebble-${mode}-cap-behind.svg"); }`,
    );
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

test("GTK 3's pebble spans comp's 8 to 72 for three buttons: its pictures, the box's padding and the buttons' margins", () => {
  const block = dashiBlock(3, { dark: false, radius: 12, accent: null });
  const box = block.slice(block.indexOf("headerbar > box.left {")).split("}")[0] ?? "";
  expect(box).toContain("padding-right: 11px;");
  expect(box).toContain("background-size: 128px 22px, 11px 22px;");
  expect(box).toContain("background-position: 2px center, right center;");
  expect(box).toContain("background-clip: content-box, padding-box;");
  expect(block).toContain("headerbar > box.left > separator.titlebutton { min-width: 0; margin: 0; padding: 0;");
  expect(block).toContain("headerbar > box.left > button.titlebutton:last-child { margin-right: -5px; }");
  // A separator shown after the buttons (gedit's bar) adds the box's spacing; zoom, before it, takes it back.
  expect(block).toContain("headerbar > box.left > button.titlebutton.maximize:not(:last-child) { margin-right: -11px; }");
  // In the box (it starts 6 in, at the header bar's padding): close from 7, each button's border 1, 6 apart, -1 after
  // each but the last, which reaches -5, then the cap's 11. Close's centre 20 in, zoom's 59.5, the pebble 8 to 72.
  const [headerbar, lead, border, spacing, trailing, last, cap] = [6, 7, 1, 6, -1, -5, 11];
  const widths = [SHAPES.close.width, SHAPES.minimize.width, SHAPES.maximize.width].map((width) => width + 2 * border);
  const [close = 0, minimize = 0, zoom = 0] = widths;
  const zoomStart = lead + close + trailing + spacing + minimize + trailing + spacing;
  expect(headerbar + lead + close / 2).toBe(20);
  expect(headerbar + zoomStart + zoom / 2).toBe(59.5);
  expect(headerbar + zoomStart + zoom + last + cap).toBe(72);
});

test("GTK 3's pictures are comp's pebble and glyphs, written once beside its gtk.css", () => {
  const pictures = gtk3Pictures();
  const pebbles = ["body", "cap"].flatMap((part) => [`${part}.svg`, `${part}-behind.svg`]);
  expect(Object.keys(pictures).sort()).toEqual(
    ["light", "dark"].flatMap((mode) => [`close-${mode}.svg`, `maximize-${mode}.svg`, ...pebbles.map((name) => `pebble-${mode}-${name}`)]).sort(),
  );
  const light = pebbleParts(WINDOW_LIGHTS.light.pebble, WINDOW_LIGHTS.light.edge, false);
  expect(pictures["pebble-light-body.svg"]).toBe(light.body);
  expect(pictures["pebble-light-cap.svg"]).toBe(light.cap);
  expect(pictures["pebble-dark-cap-behind.svg"]).toBe(pebbleParts(WINDOW_LIGHTS.dark.pebble, WINDOW_LIGHTS.dark.edge, true).cap);
  expect(pictures["close-dark.svg"]).toBe(glyphSvg("close", WINDOW_LIGHTS.dark.glyph) ?? "");

  const written = new Map<string, string>();
  const files = { read: (path: string) => written.get(path) ?? null, write: (path: string, text: string) => void written.set(path, text) };
  const paths = { 4: "/home/alexk/.config/gtk-4.0/gtk.css", 3: "/home/alexk/.config/gtk-3.0/gtk.css" } as const;
  const first = syncGtkCss({ dark: false, radius: 12, accent: null }, paths, files);
  expect(first).toContain("/home/alexk/.config/gtk-3.0/dashi/pebble-light-body.svg");
  expect(first).toContain("/home/alexk/.config/gtk-3.0/dashi/close-dark.svg");
  expect(first.filter((path) => path.includes("gtk-4.0/dashi"))).toEqual([]);
  expect(syncGtkCss({ dark: false, radius: 12, accent: null }, paths, files)).toEqual([]);
});
