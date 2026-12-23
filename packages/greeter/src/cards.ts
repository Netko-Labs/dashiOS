/** The cards under the clock at rest (LK-13): the weather and the battery in words. One with nothing to say is left out. */

import { inkGlyph, LAPTOP_PATH, type LoginCard, SKY_PATHS, skyOf } from "@dashios/ui";
import type { BatteryNow, BatteryState } from "./battery.ts";
import { WEATHER_STALE_MS, type WeatherNow } from "./weather.ts";

const BATTERY_WORDS: Record<BatteryState, string> = { charging: "Charging", full: "Charged", plugged: "Plugged in", discharging: "On battery" };

export function cardsOf(weather: WeatherNow | null, battery: BatteryNow | null, now: number): LoginCard[] {
  const cards: LoginCard[] = [];
  if (weather && now - weather.at <= WEATHER_STALE_MS) {
    const { place, temperature, high, low } = weather;
    const { glyph, words } = skyOf(weather.code);
    cards.push({
      key: "weather",
      label: place,
      glyph: inkGlyph(SKY_PATHS[glyph]),
      colour: "sky",
      figure: `${temperature}°`,
      line: `${words} · H ${high}° L ${low}°`,
      spoken: `${place}: ${temperature} degrees, ${words}, high ${high}, low ${low}`,
    });
  }
  if (battery) {
    const words = BATTERY_WORDS[battery.state];
    cards.push({
      key: "battery",
      label: "Battery",
      glyph: inkGlyph(LAPTOP_PATH),
      colour: "green",
      figure: `${battery.percent}%`,
      line: words,
      spoken: `Battery: ${battery.percent} percent, ${words}`,
    });
  }
  return cards;
}
