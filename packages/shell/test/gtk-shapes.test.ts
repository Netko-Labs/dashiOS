import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WINDOW_LIGHTS } from "@dashios/ui";
import { ARROW_NUDGE, glyphSvg, growth, HOVER_SCALE, paint, SHAPES } from "../src/appearance/lib/gtk-shapes.ts";

// M4, D1192: GTK's shapes are the compositor's. The glyph a reached shape wears is drawn as comp draws it
// (render/titlebar/paint.rs): round strokes 1.3 wide reaching 2.2 from the shape's centre, × on close, an arrow out
// on zoom, none on the bar; the shapes' sizes and the hover's growth are paint.rs's and titlebar.rs's.

const paintRs = readFileSync(join(import.meta.dir, "../../../crates/dashi-comp/src/render/titlebar/paint.rs"), "utf8");
const titlebarRs = readFileSync(join(import.meta.dir, "../../../crates/dashi-comp/src/render/titlebar.rs"), "utf8");
const constant = (source: string, name: string): string | undefined => new RegExp(`const ${name}: f32 = ([0-9.]+);`).exec(source)?.[1];

test("the measures are the compositor's", () => {
  expect(constant(paintRs, "GLYPH_STROKE")).toBe("1.3");
  expect(constant(paintRs, "GLYPH_REACH")).toBe("2.2");
  expect(Number(constant(paintRs, "ARROW_NUDGE"))).toBe(ARROW_NUDGE);
  expect(Number(constant(titlebarRs, "HOVER_SCALE"))).toBe(HOVER_SCALE);
  expect(paintRs).toContain(`Part::Close => (${SHAPES.close.width}.0, ${SHAPES.close.height}.0, ${SHAPES.close.radius}.0)`);
  expect(paintRs).toContain(`Part::Minimize => (${SHAPES.minimize.width}.0, ${SHAPES.minimize.height}.0, ${SHAPES.minimize.radius})`);
  expect(paintRs).toContain(`_ => (${SHAPES.maximize.width}.0, ${SHAPES.maximize.height}.0, ${SHAPES.maximize.radius}.0)`);
});

// D1451: the arrow's weight is in its head, so it sits half a pixel down and left of the shape's centre once grown
// (0.42 in its picture, which grows 1.18 with the shape); the × stays on the centre.
test("close wears a ×, zoom an arrow out, the bar nothing: white, round, drawn four times its size", () => {
  const close = glyphSvg("close", WINDOW_LIGHTS.light.glyph);
  expect(close).toContain('width="48" height="48" viewBox="0 0 12 12"');
  expect(close).toContain('d="M3.8 3.8L8.2 8.2M3.8 8.2L8.2 3.8"');
  expect(close).toContain('stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"');
  const zoom = glyphSvg("maximize", WINDOW_LIGHTS.dark.glyph);
  expect(zoom).toContain('viewBox="0 0 11 11"');
  expect(zoom).toContain('d="M2.88 8.12L7.28 3.72M5.08 3.72H7.28V5.92"');
  expect(glyphSvg("minimize", WINDOW_LIGHTS.light.glyph)).toBeNull();
});

test("a colour with alpha is a colour and an opacity in SVG", () => {
  expect(paint("#3D3F561F", "stroke")).toBe('stroke="#3D3F56" stroke-opacity="0.12"');
  expect(paint(WINDOW_LIGHTS.light.glyph, "stroke")).toBe('stroke="#FFFFFF"');
});

test("a reached shape grows to whole pixels on each side, the nearest to 1.18 (D1451)", () => {
  const grown = (control: "close" | "minimize" | "maximize") => SHAPES[control].width * growth(control);
  expect([grown("close"), grown("maximize"), grown("minimize")]).toEqual([14, 13, 16]);
  for (const control of ["close", "maximize"] as const) expect(Math.abs(growth(control) - HOVER_SCALE)).toBeLessThan(0.02);
});

test("no pebble: the theme names only the shapes' colours and their glyph (D1450)", () => {
  expect(Object.keys(WINDOW_LIGHTS.light).sort()).toEqual(["close", "glyph", "inactive", "minimize", "rest", "zoom"]);
  expect(paintRs).not.toContain("PEBBLE");
});
