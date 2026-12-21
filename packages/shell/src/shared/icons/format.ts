/**
 * The `.dashicon` reader (design.html IC-4; the Mochi set's `desk/src/dashicon/format.js`). A `.dashicon` is a folder:
 * `icon.json` (names and shapes, never the look's numbers) and `symbolic.svg`. `parseDashicon` reads icon.json and
 * refuses what the engine can't draw, naming the path of what is wrong: a colour written as hex, a name that is not
 * one of Ristretto's (an old palette's included), a depth step, a shape with two geometries or none, a layer of no
 * kind, a missing 32 or 16 drawing (IC-6). An icons v2 file (`"system": "v2"`, IC2-8) is read by its own shape, and
 * every colour it names must be one the palette resolves.
 */

import { isRecord, type Parsed, reject } from "@dashios/schema";
import { isRistrettoName, RISTRETTO_NAMES } from "@dashios/ui";
import { DASHICON, type DashiconSource } from "./lib/schema.ts";
import { DASHICON_V2, type V2Source } from "./lib/schema-v2.ts";
import { v2PaletteFault } from "./lib/v2-palette.ts";

const HEX_IN_TEXT = /#[0-9a-fA-F]{3,8}\b/;

/** Why the colours a document names are not Ristretto's, before its shape is read (the reasons IC-4 gives). */
function paletteFault(doc: Record<string, unknown>, where: string): string | null {
  for (const key of ["tile", "spark"] as const) {
    const name = doc[key];
    if (typeof name === "string" && !isRistrettoName(name) && !(key === "spark" && name === "own")) {
      return `${where} ${key}: "${name}" is not one of Ristretto's names (${RISTRETTO_NAMES.join(", ")}); an old palette's are refused`;
    }
  }
  if ("depth" in doc) return `${where} depth: Ristretto has no depth steps; each colour carries its own two tones`;
  if (doc.spark !== undefined && doc.spark === doc.tile) return `${where} spark: is the tile's own colour (for its own hue, stepped, write "own")`;
  return null;
}

/** icon.json's text → the icon, or why not (`where` names the file in the reason). */
export function parseDashicon(text: string, where = "icon.json"): Parsed<DashiconSource | V2Source> {
  if (HEX_IN_TEXT.test(text)) return reject(`${where} holds a colour written as hex: name a palette colour instead (IC-4)`);
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch (error) {
    return reject(`${where} is not JSON (${error instanceof Error ? error.message : String(error)})`);
  }
  if (!isRecord(doc)) return reject(`${where} is not an object`);
  if (doc.system === "v2") {
    const parsed = DASHICON_V2.parse(doc, where);
    const wrong = parsed.ok ? v2PaletteFault(parsed.value, where) : null;
    return wrong ? reject(wrong) : parsed;
  }
  const fault = paletteFault(doc, where);
  return fault ? reject(fault) : DASHICON.parse(doc, where);
}
