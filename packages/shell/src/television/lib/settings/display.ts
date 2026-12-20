/**
 * Display (decisions.md D1756): how big everything is on this screen, its resolution and refresh rate, Night Shift,
 * the words' size and when the screen turns off.
 *
 * Screen size is the screen's scale, stepped from the one a TV picks (about 720 points tall, scale.ts): Larger one
 * scale up, Smaller and Smallest one and two down. It is kept per monitor, as the desktop keeps a chosen scale, and
 * the TV lays itself out again as the screen tells its new size (D1754). A resolution or a rate is asked about, and
 * goes back by itself in 15 s when nobody keeps it, as on the desktop.
 */

import { SCALES } from "@dashi/ui";
import type { TvSetting } from "@dashi/ui/tv";
import { type ApplyResult, type DisplayManager, type Monitor, monitorLabel, ratesOf, refreshLabel, sizesOf } from "../../../display-config/index.ts";
import { leavesRoom } from "../../../displays.ts";
import type { FlagsStore } from "../../../shared/control-center/index.ts";
import { tvScaleFor } from "../scale.ts";
import { registryLine, type Stores, stepRegistry } from "./basics.ts";
import { around, beside, type Followed, followAll, type Part, Said, type Step } from "./part.ts";

export interface DisplayNeeds {
  stores: Stores;
  displays: Pick<DisplayManager, "monitors" | "setScale" | "setMode"> | null;
  /** The screen the TV is on, by its connector; it tells when the screens change. */
  screen: Followed & { getSnapshot(): { name: string } | null };
  flags: Pick<FlagsStore, "subscribe" | "getSnapshot" | "set">;
}

export const SIZE_NAMES = ["Larger", "Default", "Smaller", "Smallest"] as const;
/** Night Shift's schedule on a TV: the evening to the morning. */
export const NIGHT_SCHEDULE = { from: "21:00", to: "07:00" } as const;
const NIGHT = ["Off", "On", "9 PM to 7 AM"] as const;
const MM_PER_INCH = 25.4;
const tvScale = tvScaleFor(() => undefined);

const upright = (monitor: Monitor, mode: { width: number; height: number }) =>
  monitor.rotation === 90 || monitor.rotation === 270 ? { width: mode.height, height: mode.width } : mode;

/** Each size the screen offers, by name: its own scale for a TV, one up, and one and two down. */
export function screenSizes(monitor: Monitor): { name: (typeof SIZE_NAMES)[number]; scale: number }[] {
  if (!monitor.mode) return [];
  const mode = monitor.mode;
  const room: number[] = SCALES.filter((scale) => leavesRoom(upright(monitor, mode), scale));
  const own = room.indexOf(tvScale(monitor, mode, monitor.rotation));
  if (own < 0) return [];
  const at = (offset: number) => room[own - offset];
  return SIZE_NAMES.flatMap((name, index) => {
    const scale = at(index - 1);
    return scale === undefined ? [] : [{ name, scale }];
  });
}

/** "LS32AG32x, 32 inches · 1280 × 720 points". */
function screenNote(monitor: Monitor): string {
  const inches = Math.round(Math.hypot(monitor.widthMm, monitor.heightMm) / MM_PER_INCH);
  const named = inches > 0 ? `${monitorLabel(monitor)}, ${inches} inches` : monitorLabel(monitor);
  return monitor.frame ? `${named} · ${monitor.frame.width} × ${monitor.frame.height} points` : named;
}

export class DisplayPart implements Part {
  private monitor: Monitor | null = null;
  private asked = 0;
  private readonly said = new Said();
  private readonly stop: () => void;

  constructor(private readonly needs: DisplayNeeds) {
    this.stop = needs.screen.subscribe(() => void this.refresh());
  }

  subscribe = (listener: () => void): (() => void) => followAll(this.said, this.needs.stores.settings, this.needs.flags)(listener);

  close(): void {
    this.stop();
  }

  async refresh(): Promise<void> {
    const asked = ++this.asked;
    const name = this.needs.screen.getSnapshot()?.name;
    const monitors = (await this.needs.displays?.monitors().catch(() => [])) ?? [];
    if (asked !== this.asked) return;
    this.monitor = monitors.find((each) => each.name === name) ?? monitors.find((each) => each.lit) ?? null;
    this.said.tell();
  }

  lines(): readonly TvSetting[] {
    const { stores } = this.needs;
    const lines = [
      ...this.screenLines(),
      this.nightLine(),
      registryLine(stores, "accessibility/text-size"),
      registryLine(stores, "battery/turn-display-off", "Turn the screen off after"),
    ];
    return lines.map((line) => this.said.over(line));
  }

  step(id: string, step: Step): boolean {
    const monitor = this.monitor;
    this.said.clear();
    if (id === "size" && monitor) this.stepSize(monitor, step);
    else if (id === "resolution" && monitor) this.stepResolution(monitor, step);
    else if (id === "rate" && monitor) this.stepRate(monitor, step);
    else if (id === "night") this.stepNight(step);
    else if (id === "accessibility/text-size" || id === "battery/turn-display-off") stepRegistry(this.needs.stores, id, step);
    else return false;
    return true;
  }

  private screenLines(): TvSetting[] {
    const monitor = this.monitor;
    if (!monitor?.mode) return [];
    const { width, height, refreshMhz } = monitor.mode;
    const sizes = screenSizes(monitor);
    const size = sizes.find((each) => each.scale === monitor.scale)?.name ?? `${monitor.scale}×`;
    return [
      { id: "size", name: "Screen size", note: screenNote(monitor), words: size, acts: sizes.length > 1, steps: sizes.map((each) => each.name) },
      { id: "resolution", name: "Resolution", words: `${width} × ${height}`, acts: sizesOf(monitor.modes).length > 1 },
      { id: "rate", name: "Refresh rate", words: refreshLabel(refreshMhz), acts: ratesOf(monitor.modes, monitor.mode).length > 1 },
    ];
  }

  private nightWords(): (typeof NIGHT)[number] {
    const { from, to } = this.needs.stores.settings.getSnapshot().data.nightShift;
    if (from !== undefined && to !== undefined) return NIGHT[2];
    return this.needs.flags.getSnapshot().night ? NIGHT[1] : NIGHT[0];
  }

  private nightLine(): TvSetting {
    return { id: "night", name: "Night Shift", words: this.nightWords(), acts: true, steps: [...NIGHT] };
  }

  private stepNight(step: Step): void {
    const next = around(NIGHT, NIGHT.indexOf(this.nightWords()), step);
    const { settings } = this.needs.stores;
    settings.patch("nightShift", next === NIGHT[2] ? { ...NIGHT_SCHEDULE } : { from: undefined, to: undefined });
    // With the schedule, night-shift.ts turns it on and off at its edges; until the next one it is as it was.
    if (next !== NIGHT[2]) this.needs.flags.set({ night: next === NIGHT[1] });
  }

  private stepSize(monitor: Monitor, step: Step): void {
    const sizes = screenSizes(monitor);
    const next = beside(
      sizes,
      sizes.findIndex((each) => each.scale === monitor.scale),
      step,
    );
    if (next && next.scale !== monitor.scale) this.changed("size", this.needs.displays?.setScale(monitor.name, next.scale));
  }

  private stepResolution(monitor: Monitor, step: Step): void {
    if (!monitor.mode) return;
    const sizes = sizesOf(monitor.modes);
    const now = sizes.findIndex((each) => each.width === monitor.mode?.width && each.height === monitor.mode?.height);
    const next = beside(sizes, now, step);
    if (next && next !== sizes[now]) this.changed("resolution", this.needs.displays?.setMode(monitor.name, next));
  }

  private stepRate(monitor: Monitor, step: Step): void {
    if (!monitor.mode) return;
    const rates = ratesOf(monitor.modes, monitor.mode);
    const now = rates.indexOf(monitor.mode.refreshMhz);
    const next = beside(rates, now, step);
    if (next !== undefined && next !== monitor.mode.refreshMhz)
      this.changed("rate", this.needs.displays?.setMode(monitor.name, { ...monitor.mode, refreshMhz: next }));
  }

  /** A change to the screen: what it says while it is tried, and after. */
  private changed(id: string, result: Promise<ApplyResult> | undefined): void {
    if (!result) return;
    this.said.set(id, "Changing…");
    void result.then(
      async (done) => {
        await this.refresh();
        this.said.set(id, done.error ? "Not changed" : done.reverted ? "Went back" : null);
      },
      () => this.said.set(id, "Not changed"),
    );
  }
}
