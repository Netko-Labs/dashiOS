/** The owner's file changed from a TV (src/edit.ts; decisions.md D1761): the token goes in and never comes out. */

import { expect, test } from "bun:test";
import { edited, entitiesOf, statusOf } from "../src/edit.ts";

const TOKEN = "eyJ-a-secret-token";
const FILE = JSON.stringify({ url: "http://ha.local:8123", token: TOKEN, show: [{ entity: "light.sofa", name: "Sofa", control: false }] });

test("the status says the address and the tiles, and only that a token is kept", () => {
  const status = statusOf(FILE);
  expect(status).toEqual({ configured: true, url: "http://ha.local:8123", token: true, show: [{ entity: "light.sofa", name: "Sofa", control: false }] });
  expect(JSON.stringify(status)).not.toContain(TOKEN);
  expect(statusOf(null)).toEqual({ configured: false, url: null, token: false, show: [] });
  expect(statusOf("not json")).toMatchObject({ configured: false });
});

test("a change keeps what it doesn't name, and what was said about a tile shown already", () => {
  const moved = JSON.parse(edited(FILE, { url: " http://192.168.1.5:8123 " }));
  expect(moved).toEqual({ url: "http://192.168.1.5:8123", token: TOKEN, show: [{ entity: "light.sofa", name: "Sofa", control: false }] });
  const tiles = JSON.parse(edited(FILE, { show: [{ entity: "light.sofa" }, { entity: "climate.hall", name: "Hall" }] }));
  expect(tiles.show).toEqual([
    { entity: "light.sofa", name: "Sofa", control: false },
    { entity: "climate.hall", name: "Hall" },
  ]);
  expect(JSON.parse(edited(null, { url: "https://ha.example", token: "t" }))).toEqual({ url: "https://ha.example", token: "t", show: [] });
});

test("a change that wouldn't make a home is refused, in words that never hold the token", () => {
  expect(() => edited(null, { url: "http://ha.local" })).toThrow("token is needed");
  expect(() => edited(null, { token: TOKEN })).toThrow("address is needed");
  let said = "";
  try {
    edited(null, { url: "ftp://ha", token: TOKEN });
  } catch (error) {
    said = String(error);
  }
  expect(said).toContain("http or https");
  expect(said).not.toContain(TOKEN);
  expect(() => edited(FILE, { show: [{ entity: "not an id" }] })).toThrow("entity");
});

test("the hub's entities are those a tile is made of, lights first, doors but not every sensor", () => {
  const state = (entityId: string, friendlyName: string, deviceClass?: string) => ({
    entity_id: entityId,
    state: "on",
    attributes: { friendly_name: friendlyName, device_class: deviceClass },
  });
  const listed = entitiesOf([
    state("sensor.power", "Power"),
    state("binary_sensor.front", "Front door", "door"),
    state("binary_sensor.battery_low", "Battery low", "battery"),
    state("climate.hall", "Hall"),
    state("light.sofa", "Sofa"),
    state("person.alex", "Alex"),
    "junk",
  ]);
  expect(listed).toEqual([
    { entity: "light.sofa", name: "Sofa" },
    { entity: "climate.hall", name: "Hall" },
    { entity: "binary_sensor.front", name: "Front door" },
  ]);
});
