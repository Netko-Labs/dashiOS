/**
 * What a scene is to the renderer: `prepare` turns the job's input into a per-pixel function (run in each worker),
 * and the input carries the inks already in linear light, so a worker never loads the kit. A scene module exports
 * `prepare`; `finish` (bloom, a tone shoulder) runs once over the whole picture after the pass.
 */

import { isRecord } from "@dashios/schema";
import type { Lin } from "./colour.ts";

/** One sample at (x, y) in pixels, its colour written into `out` (linear light). */
export type Pixel = (x: number, y: number, out: Float64Array) => void;

export interface Scene {
  prepare(input: Record<string, unknown>): Pixel;
}

/** The look a wallpaper is drawn in. */
export type Look = "light" | "dark";

/** A colour's two inks: its Dark tone, and a pastel of its hue (Mochi's filling by day). */
export interface Inks {
  dark: Lin;
  pastel: Lin;
}

/** What every scene's input holds. */
export interface SceneInput {
  width: number;
  height: number;
  look: Look;
  inks: Record<string, Inks>;
}

const isLin = (value: unknown): value is Lin => Array.isArray(value) && value.length === 3 && value.every((v) => typeof v === "number" && Number.isFinite(v));

const isInks = (value: unknown): value is Inks => isRecord(value) && isLin(value.dark) && isLin(value.pastel);

/** The input a worker was sent, checked. */
export function parseInput(input: Record<string, unknown>): SceneInput {
  const { width, height, look, inks } = input;
  if (typeof width !== "number" || typeof height !== "number" || width < 1 || height < 1) throw new Error("a scene needs its size");
  if (!isRecord(inks)) throw new Error("a scene needs its inks");
  const checked: Record<string, Inks> = {};
  for (const [name, value] of Object.entries(inks)) {
    if (!isInks(value)) throw new Error(`the ink ${name} is not two colours`);
    checked[name] = value;
  }
  return { width, height, look: look === "dark" ? "dark" : "light", inks: checked };
}

/** A scene's ink by name, or a clear error naming what is missing. */
export function inkOf(input: SceneInput, name: string): Inks {
  const inks = input.inks[name];
  if (!inks) throw new Error(`no ink ${name}`);
  return inks;
}
