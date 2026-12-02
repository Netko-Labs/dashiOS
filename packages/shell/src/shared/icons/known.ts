/**
 * Dashi's list of known apps' icons (design.html IC-8; `shell/icons/known-icons.json`, data only, no logos): how each
 * other maker's app is matched (its Flatpak id, desktop ids, window class or Wayland app id, Snap name, or a pattern
 * for a family such as Steam's games), how its icon is drawn (on Dashi's milk glass, or as it is cut to the squircle),
 * at what optical size and nudge, its Dark icon, and the hue of its lamp (AN-2). A field left out is measured from the
 * app's own icon (measure.ts). Read once; a list that doesn't parse is said on the log and left empty.
 */

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { type Infer, list, literal, nullable, num, obj, optional, refine, str } from "@dashi/shape";

/** The list as the shell ships it. */
export const KNOWN_ICONS = fileURLToPath(new URL("../../../icons/known-icons.json", import.meta.url));

const ids = optional(list(str({ min: 1 })));
const MATCH = obj({
  flatpak: optional(str({ min: 1 })),
  desktop: ids,
  wmClass: ids,
  snap: optional(str({ min: 1 })),
  wmClassPattern: ids,
  iconPattern: optional(str({ min: 1 })),
  execPattern: optional(str({ min: 1 })),
});
const HUE = refine(str(), (value, where) => (value === "neutral" || /^#[0-9a-fA-F]{6}$/.test(value) ? null : `${where} is #RRGGBB or neutral`));

const KNOWN_APP = obj(
  {
    id: str({ min: 1 }),
    name: str({ min: 1 }),
    match: MATCH,
    treatment: optional(literal("glass", "as-is", "measure")),
    shape: optional(literal("free", "disc", "square", "squircle", "picture")),
    scale: optional(num({ min: 0.3, max: 1 })),
    offset: optional(refine(list(num({ min: -0.5, max: 0.5 })), (value, where) => (value.length === 2 ? null : `${where} wants [x, y]`))),
    dark: optional(nullable(str({ min: 1 }))),
    glow: optional(HUE),
    edge: optional(literal("light", "dark")),
  },
  { strict: false },
);
export type KnownApp = Infer<typeof KNOWN_APP>;

const LIST = obj({ format: literal(1), apps: list(KNOWN_APP) }, { strict: false });

let known: readonly KnownApp[] | null = null;

/** The list's apps (`path`'s, read once for the shipped one). */
export function knownApps(path: string = KNOWN_ICONS): readonly KnownApp[] {
  if (path === KNOWN_ICONS && known) return known;
  let apps: readonly KnownApp[] = [];
  try {
    const parsed = LIST.parse(JSON.parse(readFileSync(path, "utf8")), basename(path));
    if (parsed.ok) apps = parsed.value.apps;
    else console.error(`dashi-shell: ${parsed.error}`);
  } catch (error) {
    console.error(`dashi-shell: ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (path === KNOWN_ICONS) known = apps;
  return apps;
}

/** A shell glob (`*` and `?`) as a whole-string test. */
export function globMatches(pattern: string, text: string): boolean {
  const source = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${source}$`).test(text);
}

/** Whether `app` is the one an app id (a desktop id, a window's app id) or an icon file names. */
function matches(app: KnownApp, appId: string, icon: string): boolean {
  const m = app.match;
  const id = appId.replace(/\.desktop$/, "");
  if (id) {
    if (m.flatpak === id || m.snap === id || app.id === id) return true;
    if (m.desktop?.some((each) => each.replace(/\.desktop$/, "") === id)) return true;
    if (m.wmClass?.some((each) => each.toLowerCase() === id.toLowerCase())) return true;
    if (m.wmClassPattern?.some((pattern) => globMatches(pattern, id))) return true;
  }
  const iconName = icon ? basename(icon).replace(/\.(png|svg|xpm)$/i, "") : "";
  return Boolean(m.iconPattern && iconName && globMatches(m.iconPattern, iconName));
}

/** The known app an app id or its icon file names, or null. */
export function knownApp(appId: string, icon = "", apps: readonly KnownApp[] = knownApps()): KnownApp | null {
  return apps.find((app) => matches(app, appId, icon)) ?? null;
}

/** A known app's lamp hue (AN-2), or null (not known, or a neutral, many-coloured logo: a white lamp). */
export function knownGlow(appId: string, icon = "", apps: readonly KnownApp[] = knownApps()): string | null {
  const glow = knownApp(appId, icon, apps)?.glow;
  return glow && glow !== "neutral" ? glow : null;
}
