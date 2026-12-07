/**
 * Other makers' icons on the squircle (design.html IC-8). Each is drawn either on Dashi's milk (glass: its logo laid on
 * the tile at the globe's mass, its opaque box centred) or as it is (its own picture; cut to the squircle when its art
 * runs to its edges). Who decides, in order: the person's choice for all (Settings › Appearance › Other apps' icons:
 * "As they are"), Dashi's list of known apps (known.ts), then the measure (measure.ts: art to the edges as it is,
 * anything else on glass). The maker's own word in AppStream comes later. They catch no reflection of their own:
 * the mark under their key says they run. The pictures are SVG holding the logo by its path, drawn by the Metal host
 * (resvg).
 */

import { statSync } from "node:fs";
import { useSyncExternalStore } from "react";
import { pictureFile } from "./files.ts";
import { knownApp } from "./known.ts";
import { BARE_MARGIN, BARE_SHARE } from "./lib/bare.ts";
import { cutSvg, MARGIN, tileWith } from "./lib/tile.ts";
import type { IconMode } from "./lib/tones.ts";
import type { IconShapeMeasure } from "./measure.ts";
import { measureIcon } from "./measure-run.ts";
import type { IconLook } from "./types.ts";

/** The person's choice for every other app (`appearance.otherIcons`). */
export type OtherIconsChoice = "glass" | "as-is";

/** How one other app's icon is drawn. */
export interface OtherLook {
  treatment: "glass" | "as-is";
  /** The opaque box's long side as a share of the tile's (glass). */
  scale: number;
  /** The box's centre nudged, as shares of the tile's side. */
  offset: readonly [number, number];
  /** The opaque box in the picture, as shares of its canvas. */
  box: readonly [number, number, number, number];
  /** As it is: cut to the squircle (its art runs to its edges). */
  cut: boolean;
}

let choice: OtherIconsChoice = "glass";
let perApp: Readonly<Record<string, OtherIconsChoice>> = {};
const listeners = new Set<() => void>();
const measured = new Map<string, { at: number; shape: IconShapeMeasure | null }>();
const asking = new Set<string>();

/** The name the person's choice for one app is kept under: its icon file's name (`firefox` for `…/firefox.png`). */
export const iconChoiceKey = (path: string): string => path.slice(path.lastIndexOf("/") + 1).replace(/\.(png|svgz?|xpm)$/i, "");

/** The person's choices, as Settings says them (boot connects them): for all, and for one app; drawn again on a change. */
export function setOtherIconsChoice(next: OtherIconsChoice, apps: Readonly<Record<string, OtherIconsChoice>> = {}): void {
  if (next === choice && JSON.stringify(apps) === JSON.stringify(perApp)) return;
  choice = next;
  perApp = { ...apps };
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const modified = (path: string): number => {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return -1;
  }
};

/** Keep a measure of `path` (as it was at `at`, its file's mtime) and draw again: the measure's result, or a test's. */
export function rememberShape(path: string, shape: IconShapeMeasure | null, at: number = modified(path)): void {
  measured.set(path, { at, shape });
  for (const listener of listeners) listener();
}

/** The measure of `path`, or undefined while it is being taken (it is taken once per file and change). */
function shapeOf(path: string): IconShapeMeasure | null | undefined {
  const at = modified(path);
  const known = measured.get(path);
  if (known && known.at === at) return known.shape;
  if (!asking.has(path)) {
    asking.add(path);
    void measureIcon(path).then((shape) => {
      asking.delete(path);
      rememberShape(path, shape, at);
    });
  }
  return undefined;
}

/** How an icon at `path` (of the app `appId`, when known) is drawn; null while it is measured, or when it can't be. */
export function otherLook(path: string, appId = ""): OtherLook | null {
  // The host draws PNG and SVG inside a picture; anything else (an XPM) is drawn as it is, by `Picture`.
  if (!/\.(png|svgz?)$/i.test(path)) return null;
  const shape = shapeOf(path);
  if (!shape) return null;
  const known = knownApp(appId, path);
  const cut = shape.cls === "picture" || known?.shape === "picture";
  const listed = known?.treatment === "glass" || known?.treatment === "as-is" ? known.treatment : null;
  // The person's choice for the app, then for all ("As they are"), then the list, then the measure.
  const treatment = perApp[iconChoiceKey(path)] ?? (choice === "as-is" ? "as-is" : (listed ?? (cut ? "as-is" : "glass")));
  const [x = 0, y = 0] = known?.offset ?? [];
  return { treatment, scale: known?.scale ?? shape.scale, offset: [x, y], box: shape.box, cut };
}

/** `otherLook`, kept current: drawn again once the measure is in, and when the person changes their choice. */
export function useOtherLook(path: string, appId = ""): OtherLook | null {
  useSyncExternalStore(subscribe, () => `${choice}|${perApp[iconChoiceKey(path)] ?? ""}|${measured.get(path)?.at ?? "-"}`);
  return otherLook(path, appId);
}

const escapeAttr = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** The logo as an SVG image laid so its opaque box is `side` long, centred at (cx, cy) on a 1024 canvas. */
function logo(path: string, look: OtherLook, side: number, cx: number, cy: number): string {
  const [x0, y0, x1, y1] = look.box;
  const size = side / Math.max(x1 - x0, y1 - y0, 0.01);
  const x = cx - size * ((x0 + x1) / 2) + look.offset[0] * 896;
  const y = cy - size * ((y0 + y1) / 2) + look.offset[1] * 896;
  return `<image href="${escapeAttr(path)}" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${size.toFixed(2)}" height="${size.toFixed(2)}" preserveAspectRatio="xMidYMid meet"/>`;
}

/** The picture of another app's icon in `look` (the shell's look: mode, host, size), written once to the cache. */
export function otherIconFile(path: string, other: OtherLook, look: Pick<IconLook, "mode" | "host" | "size">): string {
  const mode: IconMode = look.mode;
  const name = `other-${Bun.hash(path).toString(36)}-${mode}-${look.host}-${other.treatment}-${other.cut ? "cut" : "whole"}-${Math.round(look.size)}`;
  const side = (look.size * (1024 + 2 * MARGIN)) / 896;
  if (look.host === "bare") {
    const box = 1024 + 2 * BARE_MARGIN;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-BARE_MARGIN} ${-BARE_MARGIN} ${box} ${box}" width="${((look.size / BARE_SHARE) * box) / 1024}" height="${((look.size / BARE_SHARE) * box) / 1024}">${logo(path, other, (1024 * BARE_SHARE * other.scale) / 0.68, 512, 512)}</svg>`;
    return pictureFile(name, svg);
  }
  if (other.treatment === "as-is") {
    const whole = `<image href="${escapeAttr(path)}" x="64" y="64" width="896" height="896" preserveAspectRatio="xMidYMid ${other.cut ? "slice" : "meet"}"/>`;
    return pictureFile(
      name,
      other.cut
        ? cutSvg(name, mode, side, whole)
        : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-MARGIN} ${-MARGIN} ${1024 + 2 * MARGIN} ${1024 + 2 * MARGIN}" width="${side}" height="${side}">${whole}</svg>`,
    );
  }
  const face = logo(path, other, 896 * other.scale, 512, 512);
  return pictureFile(name, tileWith(name, mode, look.host === "dock" ? "dock" : "solid", side, MARGIN, { defs: "", inside: "", light: "", face }));
}

/** The hue of another app's lamp (AN-2): the known list's, else its measured edge's; null for a neutral one (white). */
export function otherGlow(path: string, appId = ""): string | null {
  const known = knownApp(appId, path)?.glow;
  if (known) return known === "neutral" ? null : known;
  return measured.get(path)?.shape?.glow ?? null;
}
