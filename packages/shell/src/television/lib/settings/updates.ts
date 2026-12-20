/**
 * Updates (docs/tv/design.md, "Settings"; decisions.md D1762): what the look for updates last found and when, and Look
 * Now, through the desktop's own check (software/update-check.ts), which installs nothing. A TV keeps the same record
 * the desktop does, so a look from either is the other's too.
 */

import type { TvSetting } from "@dashi/ui/tv";
import { type UpdateCheck, updatesWords } from "../../../software/index.ts";
import { followAll, type Part, Said } from "./part.ts";

export interface UpdatesNeeds {
  check: Pick<UpdateCheck, "last" | "recount">;
  now?: () => number;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "just now", "5 minutes ago", "3 hours ago", "2 days ago". */
export function agoWords(then: number, now: number): string {
  const ago = Math.max(0, now - then);
  const say = (count: number, unit: string) => `${count} ${unit}${count === 1 ? "" : "s"} ago`;
  if (ago < MINUTE) return "just now";
  if (ago < HOUR) return say(Math.floor(ago / MINUTE), "minute");
  if (ago < DAY) return say(Math.floor(ago / HOUR), "hour");
  return say(Math.floor(ago / DAY), "day");
}

export class UpdatesPart implements Part {
  private readonly said = new Said();
  private looking = false;

  constructor(private readonly needs: UpdatesNeeds) {}

  subscribe = (listener: () => void): (() => void) => followAll(this.said)(listener);

  async refresh(): Promise<void> {
    this.said.tell();
  }

  lines(): readonly TvSetting[] {
    const { checkedAt, apps, system } = this.needs.check.last;
    const now = (this.needs.now ?? Date.now)();
    const waiting = updatesWords(apps, system);
    const many = apps > 1 || (apps > 0 && system > 0);
    const status = checkedAt === null ? "Not looked yet" : waiting ? `${waiting} ${many ? "are" : "is"} ready` : "Up to date";
    const note = checkedAt === null ? "Dashi installs nothing by itself" : `Looked ${agoWords(checkedAt, now)}`;
    return [
      { id: "updates", name: "Software", words: status, note, acts: false },
      this.said.over({ id: "updates-look", name: "Look now", words: "", acts: true, asks: true }),
    ];
  }

  step(id: string): boolean {
    if (id !== "updates-look") return false;
    void this.look();
    return true;
  }

  private async look(): Promise<void> {
    if (this.looking) return;
    this.looking = true;
    const before = this.needs.check.last.checkedAt;
    this.said.set("updates-look", "Looking…");
    await this.needs.check.recount().catch(() => {});
    this.looking = false;
    this.said.set("updates-look", this.needs.check.last.checkedAt === before ? "Couldn't look: try again later" : null);
  }
}
