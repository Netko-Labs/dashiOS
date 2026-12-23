/** The login screen's weather (LK-13; decisions.md D1832): the zone's city, what is sent, when it is asked, what is kept. */

import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cityOf, type Fetch, WEATHER_EVERY_MS, WEATHER_RETRY_MS, Weather } from "../src/weather.ts";
import { fakeClockEachTest } from "./support/time.ts";

const clock = fakeClockEachTest();
const ZONE = "America/Bogota";
const BODY = { current: { temperature_2m: 17.6, weather_code: 3 }, daily: { temperature_2m_max: [20.6], temperature_2m_min: [11.7] } };

/** An Open-Meteo that answers while `up`, and what it was asked. */
function meteo() {
  const net = { up: true, asked: [] as string[] };
  const fetch: Fetch = async (url) => {
    net.asked.push(url);
    if (!net.up) throw new Error("no network");
    const body = url.includes("geocoding") ? { results: [{ name: "Bogotá", latitude: 4.60971, longitude: -74.08175, country: "Colombia" }] } : BODY;
    return { ok: true, json: async () => body };
  };
  return { net, fetch };
}

test("the city is the zone's; UTC has none", () => {
  expect(["America/New_York", "America/Argentina/Buenos_Aires", "UTC", "Etc/UTC"].map(cityOf)).toEqual(["New York", "Buenos Aires", null, null]);
});

test("the city is looked up once, and only a tenth of a degree is sent", async () => {
  const { net, fetch } = meteo();
  const weather = new Weather({ fetch, zone: ZONE, path: null });
  expect(await weather.refresh()).toBe(true);
  expect(weather.get()).toEqual({ place: "Bogotá", temperature: 18, code: 3, high: 21, low: 12, at: clock.now() });
  await weather.refresh();
  expect(net.asked.filter((url) => url.includes("geocoding"))).toHaveLength(1);
  expect(net.asked[1]).toContain("latitude=4.6&longitude=-74.1&");
});

test("no network yet: asked again soon, then less and less often; answered, every half hour; stopped, never", async () => {
  const { net, fetch } = meteo();
  net.up = false;
  const weather = new Weather({ fetch, zone: ZONE, path: null });
  const stop = weather.start();
  await clock.advance(0);
  expect(net.asked).toHaveLength(1);
  await clock.advance(WEATHER_RETRY_MS);
  expect(net.asked).toHaveLength(2);
  await clock.advance(WEATHER_RETRY_MS);
  expect(net.asked).toHaveLength(2);
  net.up = true;
  await clock.advance(WEATHER_RETRY_MS);
  expect(weather.get()?.temperature).toBe(18);
  const asked = net.asked.length;
  await clock.advance(WEATHER_EVERY_MS - 1);
  expect(net.asked).toHaveLength(asked);
  await clock.advance(1);
  expect(net.asked).toHaveLength(asked + 1);
  stop();
  await clock.advance(WEATHER_EVERY_MS * 2);
  expect(net.asked).toHaveLength(asked + 1);
});

test("a zone without a city asks nobody", async () => {
  const { net, fetch } = meteo();
  new Weather({ fetch, zone: "UTC", path: null }).start();
  await clock.advance(WEATHER_EVERY_MS);
  expect(net.asked).toEqual([]);
});

test("the last answer is kept for the next start, not for another zone, and a broken file is none", async () => {
  const folder = mkdtempSync(join(tmpdir(), "greeter-weather-"));
  try {
    const path = join(folder, "state", "weather.json");
    const { fetch } = meteo();
    await new Weather({ fetch, zone: ZONE, path }).refresh();
    expect(new Weather({ fetch, zone: ZONE, path }).get()?.place).toBe("Bogotá");
    expect(new Weather({ fetch, zone: "Europe/Lisbon", path }).get()).toBeNull();
    expect(readFileSync(path, "utf8")).toContain('"zone":"America/Bogota"');
    writeFileSync(path, '{"zone":"America/Bogota","now":7}');
    expect(new Weather({ fetch, zone: ZONE, path }).get()).toBeNull();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
