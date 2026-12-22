/** Control Center's tile glyphs (the Wi-Fi, speaker, and sun glyphs are glyphs.ts's). */

import { glyphs } from "@dashios/ui";
import { glyph } from "../shared/inks/index.ts";
import * as knobs from "../shared/settings/index.ts";

const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${body}</svg>`;
const stroke = (d: string, width = 1.4) => `<path d="${d}" stroke="#000" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;

/** The same current symbols as the matching Settings panes. */
export const BLUETOOTH = knobs.BLUETOOTH;
export const MOON = knobs.MOON;
export const CONTRAST = knobs.CONTRAST;
export const LOCK = knobs.LOCK;
export const SUNSET = knobs.NIGHT_SHIFT;
export const CHEVRON_RIGHT = glyphs.CHEVRON_RIGHT;
export const CHEVRON_LEFT = glyphs.CHEVRON_LEFT;
export const BATTERY = knobs.BATTERY;

/** Charging: a bolt. */
export const BOLT = svg(`<path d="M8.9 1.6L2.9 9.4h4.6l-.7 5 6-7.8H8.2z" fill="#000"/>`);

export const PADLOCK = LOCK;

/** Mirroring: two screens, the same picture on each. */
export const MIRROR = svg(
  `<rect x="1.4" y="3" width="7" height="5.2" rx="1" stroke="#000" stroke-width="1.3" fill="none"/><rect x="7.6" y="7.8" width="7" height="5.2" rx="1" stroke="#000" stroke-width="1.3" fill="none"/>${stroke("M3.4 6.6l1.5-1.1 1.5 1.1M9.6 11.4l1.5-1.1 1.5 1.1", 1.1)}`,
);

/** A lit lid: the open lid with a bar of light across it (an applet's lid light). */
export const LID_LIGHT = svg(`${stroke("M2.4 13.2h11.2M3.8 13.2l1.4-9.4h5.6l1.4 9.4")}${stroke("M6 9.6l4-1.6", 1.9)}`);

/** Personal Hotspot: a dot with waves on either side. */
export const HOTSPOT = svg(
  `<circle cx="8" cy="8.4" r="1.5" fill="#000"/>${stroke("M5.3 11a3.8 3.8 0 0 1 0-5.2M10.7 5.8a3.8 3.8 0 0 1 0 5.2M3.1 13.1a6.8 6.8 0 0 1 0-9.4M12.9 3.7a6.8 6.8 0 0 1 0 9.4", 1.3)}`,
);

/** Edit mode's marks: take a tile away, put one in. */
export const MINUS = glyphs.REMOVE;
export const PLUS = glyphs.ADD;
export const PUZZLE = knobs.PUZZLE;
export const NOTE = glyph("music");
