/**
 * Changing the owner's file from a TV (docs/tv/design.md, "Settings"; decisions.md D1761), for `dashi-home-configure`,
 * which polkit runs as root: what it says without the token, a change merged into it and checked as the service
 * checks it, and the hub's entities a tile can be made of. The token goes in and never comes out: no status, error or
 * list holds it.
 */

import { type Infer, lenientList, list, maybe, obj, optional, str } from "@dashi/shape";
import { type Config, parseConfig, type Shown } from "./config.ts";
import { ENTITY_STATE } from "./tiles.ts";

/** A change from the TV: any of the three; the token kept when none is given. */
export const CHANGE = obj({ url: optional(str()), token: optional(str()), show: optional(list(obj({ entity: str(), name: optional(str()) }), { max: 64 })) });
export type Change = Infer<typeof CHANGE>;

export interface HomeStatus {
  /** Whether the file is there. */
  configured: boolean;
  url: string | null;
  /** Whether a token is kept: never what it is. */
  token: boolean;
  show: readonly Shown[];
}

const parsed = (text: string | null): Config | null => {
  if (text === null) return null;
  try {
    return parseConfig(text);
  } catch {
    return null;
  }
};

/** What the file says, without its token; a file that doesn't parse is as good as none. */
export function statusOf(text: string | null): HomeStatus {
  const config = parsed(text);
  return config
    ? { configured: true, url: config.url, token: config.token.length > 0, show: config.show }
    : { configured: false, url: null, token: false, show: [] };
}

/** The file with the change in it, checked as the service reads it; throws saying what is wrong, never the token. */
export function edited(text: string | null, change: Change): string {
  const before = parsed(text);
  const url = change.url ?? before?.url;
  const token = change.token ?? before?.token;
  if (url === undefined) throw new Error("the hub's address is needed first");
  if (token === undefined || token.trim() === "") throw new Error("the hub's token is needed first");
  // What was said about a tile already shown (control, a name) stays with it.
  const show = change.show?.map((tile) => before?.show.find((each) => each.entity === tile.entity) ?? tile) ?? before?.show ?? [];
  const next = { url: url.trim(), token: token.trim(), show };
  parseConfig(JSON.stringify(next));
  return `${JSON.stringify(next, null, 2)}\n`;
}

/** A thing in the house a tile can be made of. */
export interface Entity {
  entity: string;
  name: string;
}

/** The kinds a tile is made of (tiles.ts), in the order they are listed: lights first. */
const LISTED = ["light", "scene", "switch", "fan", "input_boolean", "climate", "weather", "lock", "cover", "binary_sensor"];
const OPENINGS = new Set(["door", "window", "garage_door", "opening", "motion", "occupancy"]);
/** The most listed: a house has hundreds. */
export const ENTITIES_MAX = 40;

/** The hub's `/api/states` as the entities a tile can be made of, by kind then name. */
export function entitiesOf(states: unknown): Entity[] {
  const entities = (maybe(lenientList(ENTITY_STATE, { max: 5000 }), states) ?? [])
    .filter((state) => {
      const domain = state.entity_id.slice(0, state.entity_id.indexOf("."));
      if (!LISTED.includes(domain)) return false;
      return domain !== "binary_sensor" || OPENINGS.has(state.attributes.device_class ?? "");
    })
    .map((state) => ({ entity: state.entity_id, name: state.attributes.friendly_name ?? state.entity_id }));
  const rank = (entity: string) => LISTED.indexOf(entity.slice(0, entity.indexOf(".")));
  return entities.sort((a, b) => rank(a.entity) - rank(b.entity) || a.name.localeCompare(b.name)).slice(0, ENTITIES_MAX);
}
