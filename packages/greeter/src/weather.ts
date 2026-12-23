/**
 * The weather on the login screen's card, from Open-Meteo as the shell's widget has it (free, no key; CC BY 4.0 data).
 * Nobody has signed in, so it is only for the city of this computer's time zone: its name is looked up once and kept,
 * and then only its coordinates, rounded to a tenth of a degree (about 11 km), are sent. No network, no zone with a city,
 * or an answer over two hours old: no card.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type Infer, lenientList, list, maybe, num, obj, str } from "@dashios/schema";
import { memoryPath } from "./memory.ts";
import { Store } from "./store.ts";

export const WEATHER_EVERY_MS = 30 * 60_000;
/** The network is often not up yet when the login screen is: asked again after this, then twice as long each time. */
export const WEATHER_RETRY_MS = 30_000;
export const WEATHER_STALE_MS = 2 * 60 * 60_000;
const ANSWER_WITHIN_MS = 10_000;

const PLACE = obj({ name: str(), latitude: num(), longitude: num() }, { strict: false });
const FOUND = obj({ results: lenientList(PLACE) }, { strict: false });
const FORECAST = obj(
  {
    current: obj({ temperature_2m: num(), weather_code: num() }, { strict: false }),
    daily: obj({ temperature_2m_max: list(num()), temperature_2m_min: list(num()) }, { strict: false }),
  },
  { strict: false },
);
/** °C, rounded; `at` is when the answer came (ms). */
const NOW = obj({ place: str(), temperature: num(), code: num(), high: num(), low: num(), at: num() });
const KEPT = obj({ zone: str(), place: PLACE, now: NOW });

export type WeatherNow = Infer<typeof NOW>;
type Place = Infer<typeof PLACE>;

export type Fetch = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export interface WeatherOptions {
  fetch?: Fetch;
  zone?: string;
  /** Where the last answer is kept; null: nowhere. */
  path?: string | null;
}

/** The city a time zone is named after ("America/New_York" is New York); none for UTC and the like. */
export function cityOf(zone: string): string | null {
  const parts = zone.split("/");
  if (parts.length < 2 || parts[0] === "Etc") return null;
  return parts.at(-1)?.replaceAll("_", " ") ?? null;
}

const tenth = (degrees: number): number => Math.round(degrees * 10) / 10;

export class Weather extends Store<WeatherNow | null> {
  private readonly fetch: Fetch;
  private readonly zone: string;
  private readonly path: string | null;
  private place: Place | null = null;

  constructor(options: WeatherOptions = {}) {
    super(null);
    this.fetch = options.fetch ?? ((url) => fetch(url, { signal: AbortSignal.timeout(ANSWER_WITHIN_MS) }));
    this.zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    this.path = options.path === undefined ? join(dirname(memoryPath()), "weather.json") : options.path;
    const kept = this.recall();
    if (kept?.zone !== this.zone) return;
    this.place = kept.place;
    this.set(kept.now);
  }

  /** Asks now, soon again until there is an answer, then every half hour; the returned function stops. */
  start(): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isStopped = false;
    let wait = WEATHER_RETRY_MS;
    const ask = async (): Promise<void> => {
      const isAnswered = await this.refresh();
      if (isStopped) return;
      timer = setTimeout(ask, isAnswered ? WEATHER_EVERY_MS : wait);
      wait = isAnswered ? WEATHER_RETRY_MS : Math.min(wait * 2, WEATHER_EVERY_MS);
    };
    if (cityOf(this.zone)) void ask();
    return () => {
      isStopped = true;
      clearTimeout(timer);
    };
  }

  /** Asks once; whether an answer came. */
  async refresh(): Promise<boolean> {
    try {
      this.place ??= await this.locate();
      if (!this.place) return false;
      const { name, latitude, longitude } = this.place;
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${tenth(latitude)}&longitude=${tenth(longitude)}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;
      const reply = await this.fetch(url);
      const body = reply.ok ? maybe(FORECAST, await reply.json()) : null;
      if (!body) return false;
      const { temperature_2m: temperature, weather_code: code } = body.current;
      const now = {
        place: name,
        temperature: Math.round(temperature),
        code,
        high: Math.round(body.daily.temperature_2m_max[0] ?? temperature),
        low: Math.round(body.daily.temperature_2m_min[0] ?? temperature),
        at: Date.now(),
      };
      this.set(now);
      this.keep({ zone: this.zone, place: this.place, now });
      return true;
    } catch {
      return false;
    }
  }

  private async locate(): Promise<Place | null> {
    const city = cityOf(this.zone);
    if (!city) return null;
    const reply = await this.fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=${encodeURIComponent(city)}`);
    return (reply.ok ? maybe(FOUND, await reply.json())?.results[0] : undefined) ?? null;
  }

  private recall(): Infer<typeof KEPT> | null {
    if (!this.path) return null;
    try {
      return maybe(KEPT, JSON.parse(readFileSync(this.path, "utf8"))) ?? null;
    } catch {
      return null;
    }
  }

  private keep(answer: Infer<typeof KEPT>): void {
    if (!this.path) return;
    try {
      mkdirSync(dirname(this.path), { recursive: true });
      writeFileSync(this.path, `${JSON.stringify(answer)}\n`);
    } catch {
      // Not kept, it only costs the next start its first answer.
    }
  }
}
