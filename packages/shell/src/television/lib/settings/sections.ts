/**
 * The TV's settings' sections, in order (docs/tv/design.md, "Settings"; decisions.md D1756): each with the glyph and
 * colour its desktop pane wears, or the nearest. A section whose lines aren't on the TV yet says so.
 */

import { glyphs } from "@dashi/ui";
import type { TvSettingsSection } from "@dashi/ui/tv";
import { BLUETOOTH, CLOCK, DISPLAY, HISTORY, IMAGE, INFO, LOCK, SPARK, VOLUME, WIFI } from "../../../shared/settings/index.ts";

export type SectionId = "display" | "sound" | "network" | "bluetooth" | "time" | "voice" | "home" | "look" | "signin" | "updates" | "about";

export type SectionLook = Omit<TvSettingsSection, "lines">;

const LATER = "Coming to the TV soon";

export const SECTIONS: readonly (SectionLook & { id: SectionId })[] = [
  { id: "display", title: "Display", glyph: DISPLAY, colour: "blue" },
  { id: "sound", title: "Sound", glyph: VOLUME, colour: "pink" },
  { id: "network", title: "Network", glyph: WIFI, colour: "sapphire" },
  { id: "bluetooth", title: "Bluetooth", glyph: BLUETOOTH, colour: "blue", empty: LATER },
  { id: "time", title: "Date & Time", glyph: CLOCK, colour: "peach" },
  { id: "voice", title: "Voice & Agent", glyph: SPARK, colour: "mauve", empty: LATER },
  { id: "home", title: "Home", glyph: glyphs.HOUSE, colour: "green", empty: LATER },
  { id: "look", title: "Wallpaper & Look", glyph: IMAGE, colour: "teal" },
  { id: "signin", title: "Sign-in & PIN", glyph: LOCK, colour: "overlay", empty: "Signing in is set on this computer's login screen" },
  { id: "updates", title: "Updates", glyph: HISTORY, colour: "sky", empty: LATER },
  { id: "about", title: "About", glyph: INFO, colour: "overlay" },
];
