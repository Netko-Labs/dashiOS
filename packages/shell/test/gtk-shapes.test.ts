import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WINDOW_LIGHTS } from "@dashi/ui";
import { glyphSvg, HOVER_SCALE, PEBBLE, paint, pebbleParts, SHAPES } from "../src/appearance/lib/gtk-shapes.ts";

// M4, D1192: GTK's shapes are the compositor's. The glyph a reached shape wears is drawn as comp draws it
// (render/titlebar/paint.rs): round strokes 1.3 wide reaching 2.2 from the shape's centre, × on close, an arrow out
// on zoom, none on the bar; the shapes' sizes and the hover's growth are paint.rs's and titlebar.rs's.

const paintRs = readFileSync(join(import.meta.dir, "../../../crates/dashi-comp/src/render/titlebar/paint.rs"), "utf8");
const titlebarRs = readFileSync(join(import.meta.dir, "../../../crates/dashi-comp/src/render/titlebar.rs"), "utf8");
const constant = (source: string, name: string): string | undefined => new RegExp(`const ${name}: f32 = ([0-9.]+);`).exec(source)?.[1];

test("the measures are the compositor's", () => {
  expect(constant(paintRs, "GLYPH_STROKE")).toBe("1.3");
  expect(constant(paintRs, "GLYPH_REACH")).toBe("2.2");
  expect(Number(constant(titlebarRs, "HOVER_SCALE"))).toBe(HOVER_SCALE);
  expect(paintRs).toContain(`Part::Close => (${SHAPES.close.width}.0, ${SHAPES.close.height}.0, ${SHAPES.close.radius}.0)`);
  expect(paintRs).toContain(`Part::Minimize => (${SHAPES.minimize.width}.0, ${SHAPES.minimize.height}.0, ${SHAPES.minimize.radius})`);
  expect(paintRs).toContain(`_ => (${SHAPES.maximize.width}.0, ${SHAPES.maximize.height}.0, ${SHAPES.maximize.radius}.0)`);
});

test("close wears a ×, zoom an arrow out, the bar nothing: white, round, drawn four times its size", () => {
  const close = glyphSvg("close", WINDOW_LIGHTS.light.glyph);
  expect(close).toContain('width="48" height="48" viewBox="0 0 12 12"');
  expect(close).toContain('d="M3.8 3.8L8.2 8.2M3.8 8.2L8.2 3.8"');
  expect(close).toContain('stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"');
  const zoom = glyphSvg("maximize", WINDOW_LIGHTS.dark.glyph);
  expect(zoom).toContain('viewBox="0 0 11 11"');
  expect(zoom).toContain('d="M3.3 7.7L7.7 3.3M5.5 3.3H7.7V5.5"');
  expect(glyphSvg("minimize", WINDOW_LIGHTS.light.glyph)).toBeNull();
});

test("a colour with alpha is a colour and an opacity in SVG", () => {
  expect(paint(WINDOW_LIGHTS.light.pebble, "fill")).toBe('fill="#FFFFFF" fill-opacity="0.85"');
  expect(paint(WINDOW_LIGHTS.light.glyph, "stroke")).toBe('stroke="#FFFFFF"');
});

test("the pebble is two pictures that meet in its straight band: a long body and its right end", () => {
  const { body, cap } = pebbleParts(WINDOW_LIGHTS.light.pebble, WINDOW_LIGHTS.light.edge, false);
  expect(paintRs).toContain(`PEBBLE: (f32, f32) = (64.0, ${PEBBLE.height}.0)`);
  expect(body).toContain('width="512" height="88" viewBox="0 0 128 22"');
  expect(body).toContain('<rect x="0" width="128" height="22" rx="11" fill="#FFFFFF" fill-opacity="0.85"/>');
  expect(cap).toContain('width="44" height="88" viewBox="0 0 11 22"');
  // The cap is the right half of a pill 22 wide: its left half lies outside the picture.
  expect(cap).toContain('<rect x="-11" width="22" height="22" rx="11"');
  expect(cap).toContain('<rect x="-10.5" y="0.5" width="21" height="21" rx="10.5" fill="none" stroke="#3D3F56" stroke-opacity="0.12" stroke-width="1"/>');
  // A cap a pixel wider keeps a pixel of the band before its round end.
  expect(pebbleParts(WINDOW_LIGHTS.light.pebble, WINDOW_LIGHTS.light.edge, false, 12).cap).toContain('viewBox="0 0 12 22"><rect x="-10" width="22"');
  // Behind a window not in front, the fill is half there; the edge stays.
  const behind = pebbleParts(WINDOW_LIGHTS.dark.pebble, WINDOW_LIGHTS.dark.edge, true);
  expect(behind.body).toContain('fill="#1F1F23" fill-opacity="0.45"');
  expect(behind.cap).toContain('stroke="#FFFFFF" stroke-opacity="0.1"');
});
