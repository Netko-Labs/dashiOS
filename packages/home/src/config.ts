/**
 * The owner's file (`/etc/dashi/home.json`, root's alone: it holds the hub's token): where the hub is and what may be
 * seen by anyone in the room. Nothing is shown that isn't listed.
 *
 *   { "url": "http://homeassistant.local:8123", "token": "…",
 *     "show": [{ "entity": "light.sofa", "name": "Sofa" }, { "entity": "switch.kettle", "control": true }] }
 */

import { bool, type Infer, list, must, obj, optional, refine, str } from "@dashi/shape";

const ENTITY = /^[a-z0-9_]+\.[a-z0-9_]+$/;

const SHOWN = obj({
  entity: refine(str(), (id, where) => (ENTITY.test(id) ? null : `${where} is not an entity's id, like light.sofa`)),
  name: optional(str()),
  /** Whether it can be worked before anyone signs in; what that is by default is the kind's (tiles.ts). */
  control: optional(bool()),
});
export type Shown = Infer<typeof SHOWN>;

const isHttp = (url: string): boolean => URL.canParse(url) && ["http:", "https:"].includes(new URL(url).protocol);

const CONFIG = obj({ url: refine(str(), (url, where) => (isHttp(url) ? null : `${where} is not an http or https address`)), token: str(), show: list(SHOWN) });
export type Config = Infer<typeof CONFIG>;

/** The file's text as the configuration; throws saying what is wrong with it, never what the token is. */
export function parseConfig(text: string): Config {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    // The parser's own message quotes the text, which holds the token.
    throw new Error("it is not JSON");
  }
  return must(CONFIG, value, "the file");
}

/** Where the hub's WebSocket is. */
export function socketUrl(url: string): string {
  const at = new URL(url);
  at.protocol = at.protocol === "https:" ? "wss:" : "ws:";
  at.pathname = `${at.pathname.replace(/\/$/, "")}/api/websocket`;
  return at.href;
}
