/**
 * Date & Time (decisions.md D1756): setting the clock from the network, the time zone found by typing a city, 24-hour
 * time, and today. The clock and the zone are the system's (timedated, through the desktop's region store), so a
 * change asks who it is on the TV's prompt; 24-hour time is the person's, in settings.json.
 */

import type { TvSetting } from "@dashi/ui/tv";
import { describeFailure, type RegionStore, searchZones, type Zone } from "../../../region/index.ts";
import { clockPrefsFrom, usesHour24 } from "../../../shared/time/index.ts";
import type { Stores } from "./basics.ts";
import type { AskText, TextMatch } from "./network.ts";
import { followAll, onOff, type Part, Said } from "./part.ts";

export interface TimeNeeds {
  stores: Stores;
  region: Pick<RegionStore, "subscribe" | "getSnapshot" | "setTimezone" | "setNtp">;
  askText: AskText;
  now?: () => Date;
}

/** How many cities the hint names while a zone is typed. */
const HINTED = 3;

/** "Bogotá (GMT−5)". */
const zoneWords = (zone: Zone | undefined, id: string): string => (zone ? `${zone.city} (${describeOffset(zone)})` : id);
const describeOffset = (zone: Zone): string => {
  const hours = zone.offset / 60;
  if (hours === 0) return "GMT";
  const whole = Number.isInteger(hours) ? String(Math.abs(hours)) : Math.abs(hours).toFixed(1);
  return `GMT${hours < 0 ? "−" : "+"}${whole}`;
};
const placeOf = (zone: Zone): string => (zone.country ? `${zone.city}, ${zone.country}` : zone.city);

/** What the hint says as a city is typed: the one OK takes; the others are listed under it (zoneMatches). */
export function zoneHint(zones: readonly Zone[], typed: string): string {
  if (typed.trim() === "") return "Type a city, then OK";
  const [first] = searchZones(zones, typed);
  return first ? `OK sets ${placeOf(first)} · Left chooses another` : "No city by that name";
}

/** The cities typed so far names, each with its country, its offset and the time there: "GMT−5 · 11:24 PM". */
export function zoneMatches(zones: readonly Zone[], typed: string, now: Date): TextMatch[] {
  if (typed.trim() === "") return [];
  return searchZones(zones, typed)
    .slice(0, HINTED)
    .map((zone) => ({ title: zone.city, detail: zone.country ?? "", trailing: `${describeOffset(zone)} · ${timeIn(zone.id, now)}` }));
}

const timeIn = (zone: string, now: Date): string => now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone });

export class TimePart implements Part {
  private readonly said = new Said();

  constructor(private readonly needs: TimeNeeds) {}

  subscribe = (listener: () => void): (() => void) => followAll(this.said, this.needs.region, this.needs.stores.settings)(listener);

  lines(): readonly TvSetting[] {
    const region = this.needs.region.getSnapshot();
    const hour24 = this.hour24();
    const today = (this.needs.now?.() ?? new Date()).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: region.timezone });
    const zone = region.zones.find((each) => each.id === region.timezone);
    const lines: TvSetting[] = [
      ...(region.canNtp ? [{ id: "ntp", name: "Set the time automatically", words: onOff(region.ntp), acts: true, steps: ["On", "Off"] }] : []),
      { id: "zone", name: "Time zone", words: zoneWords(zone, region.timezone), acts: region.available === true, opens: true },
      { id: "clock", name: "24-hour time", words: onOff(hour24), acts: true, steps: ["On", "Off"] },
      { id: "today", name: "Today", words: today, acts: false },
    ];
    return lines.map((line) => this.said.over(line));
  }

  step(id: string): boolean {
    const { region, stores } = this.needs;
    if (id === "ntp") this.write(id, region.setNtp(!region.getSnapshot().ntp));
    else if (id === "zone") this.askZone();
    else if (id === "clock") stores.settings.patch("clock", { hour24: !this.hour24() });
    else return false;
    return true;
  }

  private hour24 = (): boolean => usesHour24(clockPrefsFrom(this.needs.stores.settings.getSnapshot().data));

  private askZone(): void {
    const zones = (): readonly Zone[] => this.needs.region.getSnapshot().zones;
    this.needs.askText({
      question: "Time zone",
      about: "Type the city you're in",
      placeholder: "A city",
      secure: false,
      hint: (typed) => zoneHint(zones(), typed),
      answer: (typed) => this.chooseZone(zones(), typed, 0),
      matches: {
        list: (typed) => zoneMatches(zones(), typed, this.needs.now?.() ?? new Date()),
        choose: (index, typed) => this.chooseZone(zones(), typed, index),
      },
    });
  }

  /** The `index`th city the words name becomes the zone; words say why not. */
  private chooseZone(zones: readonly Zone[], typed: string, index: number): string | null {
    const zone = searchZones(zones, typed)[index];
    if (!zone) return typed.trim() === "" ? "Type a city first" : "No city by that name";
    this.write("zone", this.needs.region.setTimezone(zone.id));
    return null;
  }

  /** A system change: it may ask for the password first. */
  private write(id: string, done: Promise<Parameters<typeof describeFailure>[0] | null>): void {
    this.said.set(id, "Waiting for the password");
    void done.then(
      (failure) => this.said.set(id, failure ? describeFailure(failure) : null),
      () => this.said.set(id, "Not changed"),
    );
  }
}
