/** The hub's side of the service, against a stand-in for its WebSocket: signing in, changes, acting, losing it. */

import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { Hub, type LinkEvents } from "../src/hub.ts";
import type { EntityState } from "../src/tiles.ts";

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

const CONFIG = { url: "http://hub.local:8123", token: "secret", show: [{ entity: "light.sofa" }] };
const light = (state: string, entityId = "light.sofa") => ({ entity_id: entityId, state, attributes: {} });

function setUp() {
  const links: { events: LinkEvents; sent: Record<string, unknown>[]; closed: boolean }[] = [];
  const heard: [boolean, string[]][] = [];
  const said: string[] = [];
  const hub = new Hub(
    CONFIG,
    {
      onChange: (online, states: ReadonlyMap<string, EntityState>) => heard.push([online, [...states.values()].map((each) => each.state)]),
      log: (words) => said.push(words),
    },
    (_url, events) => {
      const link = { events, sent: [] as Record<string, unknown>[], closed: false };
      links.push(link);
      return { send: (text) => void link.sent.push(JSON.parse(text)), close: () => void (link.closed = true) };
    },
  );
  const tell = (message: object): void => links.at(-1)?.events.onMessage(JSON.stringify(message));
  const signIn = (): void => {
    tell({ type: "auth_required" });
    tell({ type: "auth_ok" });
    tell({ id: 2, type: "result", success: true, result: [light("off"), light("on", "light.hall"), { broken: true }] });
  };
  hub.start();
  return { hub, links, heard, said, tell, signIn };
}

test("it signs in, keeps the listed entity alone and hears it change", () => {
  const { links, heard, tell, signIn } = setUp();
  signIn();
  expect(links[0]?.sent.map((each) => each.type)).toEqual(["auth", "subscribe_events", "get_states"]);
  tell({ id: 1, type: "event", event: { data: { entity_id: "light.hall", new_state: light("off", "light.hall") } } });
  tell({ id: 1, type: "event", event: { data: { entity_id: "light.sofa", new_state: light("on") } } });
  expect(heard).toEqual([
    [true, ["off"]],
    [true, ["on"]],
  ]);
});

test("acting asks the hub's own service, and only while it answers", () => {
  const { hub, links, signIn } = setUp();
  hub.act("light.sofa");
  expect(links[0]?.sent).toEqual([]);
  signIn();
  hub.act("light.sofa");
  expect(links[0]?.sent.at(-1)).toEqual({ id: 3, type: "call_service", domain: "light", service: "toggle", target: { entity_id: "light.sofa" } });
});

test("a lost hub is said and tried again, later each time", () => {
  const { links, heard, signIn } = setUp();
  signIn();
  links[0]?.events.onClose();
  expect(heard.at(-1)).toEqual([false, ["off"]]);
  jest.advanceTimersByTime(2_000);
  expect(links.length).toBe(2);
  links[1]?.events.onClose();
  jest.advanceTimersByTime(2_000);
  expect(links.length).toBe(2);
  jest.advanceTimersByTime(2_000);
  expect(links.length).toBe(3);
});

test("a refused token is not tried again, and is not in the log", () => {
  const { links, said, tell } = setUp();
  tell({ type: "auth_required" });
  tell({ type: "auth_invalid", message: "nope" });
  links[0]?.events.onClose();
  jest.advanceTimersByTime(600_000);
  expect([links.length, links[0]?.closed]).toEqual([1, true]);
  expect(said.join()).not.toContain("secret");
});
