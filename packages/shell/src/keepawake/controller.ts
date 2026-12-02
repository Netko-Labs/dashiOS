/**
 * Keep Awake (the design's README, "How it works"): while on, the computer
 * doesn't sleep by itself and the screens don't dim, blank or lock. It is a
 * hold in the desktop's store (inhibit/: idle reads it, as for a video) and a
 * logind block on `idle:sleep`; with "Keep working with the lid closed" it
 * also holds `handle-lid-switch` (lib/locks.ts), and Dashi handles the lid:
 *
 *  - shut with no monitor: the screen locks at once and every screen goes
 *    off, while the session runs (music, agents, downloads, the network);
 *  - shut with a monitor: today's docked behaviour (display-config/);
 *  - opened: the screens come back to the lock.
 *
 * It ends when its time runs out, a run or download it waited for finishes,
 * the person (or the agent that turned it on) turns it off, Allow Sleep, or a
 * guard lets go (lib/guards.ts, said once). If the lid is shut with no
 * monitor then, the computer sleeps: Keep Awake lets go of its locks first,
 * then asks (logind would refuse a sleep its own lock blocks).
 *
 * Time is the wall clock's, looked at again at least every minute, so a
 * time that passed while the computer slept ends it as soon as it wakes.
 */

import { InhibitFlag } from "../inhibit/index.ts";
import { GuardWatch } from "./lib/guards.ts";
import { LID_LOCK, SLEEP_LOCK, WantedLock } from "./lib/locks.ts";
import { KeepAwakeTimers } from "./lib/timers.ts";
import { lengthMs, limitMs } from "./settings.ts";
import type { AgentAnswer, KeepAwakeBy, KeepAwakeDeps, KeepAwakeSnapshot, KeepAwakeUntil, OffReason } from "./types.ts";
import { guardLine } from "./words.ts";

/** Keep Awake's own hold in the desktop's store: never listed among the apps keeping it awake. */
export const KEEP_AWAKE_OWNER = "dashi:keep-awake";

const PERSON: KeepAwakeBy = { kind: "person" };

const isGuard = (reason: OffReason): reason is "battery" | "heat" | "limit" => reason === "battery" || reason === "heat" || reason === "limit";

export class KeepAwake {
  private on = false;
  private until: KeepAwakeUntil | null = null;
  private by: KeepAwakeBy | null = null;
  private hold: number | null = null;
  private darkened = false;
  private snapshot: KeepAwakeSnapshot;
  private readonly listeners = new Set<() => void>();
  private readonly guards = new GuardWatch();
  private readonly sleepLock: WantedLock;
  private readonly lidLock: WantedLock;
  private readonly timers = new KeepAwakeTimers();
  private readonly stopLid: () => void;
  private looking = false;
  private lookAgain = false;

  constructor(private readonly deps: KeepAwakeDeps) {
    this.sleepLock = new WantedLock(SLEEP_LOCK, deps.takeLock, () => this.changed());
    this.lidLock = new WantedLock(LID_LOCK, deps.takeLock, () => this.changed());
    this.stopLid = deps.lid?.onChange(() => this.changed()) ?? (() => {});
    this.snapshot = this.build();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): KeepAwakeSnapshot => this.snapshot;

  /** Turn it on until `until` says, else for the length Settings chose; on already, it waits for the new choice. */
  turnOn(until: KeepAwakeUntil | null = null, by: KeepAwakeBy = PERSON): void {
    this.on = true;
    this.until = until ?? this.chosenUntil();
    this.by = by;
    this.hold ??= this.deps.holds.add({
      owner: KEEP_AWAKE_OWNER,
      appId: "keep-awake",
      reason: "Keep Awake",
      flags: InhibitFlag.idle | InhibitFlag.suspend,
      via: "dashi",
    });
    this.timers.cancelSleep();
    this.guards.reset();
    this.scheduleEnd();
    this.changed();
  }

  turnOff(reason: OffReason = "person"): void {
    this.end(reason);
  }

  toggle(): void {
    if (this.on) this.turnOff();
    else this.turnOn();
  }

  /**
   * "Keep working with the lid closed", remembered (settings.json, so Settings' switch is the same). Turned off
   * while the lid is shut with nobody to see, it is as if the lid had just closed without it: Keep Awake lets go
   * and the computer sleeps (`followLid`).
   */
  setLid(on: boolean): void {
    this.deps.saveLid(on);
    this.changed();
  }

  /** Allow Sleep: Keep Awake off, and the apps' holds there are now ignored until they let go. */
  allowSleep(): void {
    this.end("allow-sleep");
    this.deps.holds.ignoreAll();
  }

  /** An agent turns it on for itself: for `minutes`, or until its run ends (it disconnects). On already, it is left so. */
  forAgent(agent: { id: number; name: string }, minutes: number | null): AgentAnswer {
    if (this.on && !(this.by?.kind === "agent" && this.by.id === agent.id)) return "already-on";
    const until: KeepAwakeUntil =
      minutes === null
        ? { kind: "runs", runs: [{ id: `agent:${agent.id}`, name: agent.name, where: null }] }
        : { kind: "time", at: Date.now() + minutes * 60_000, length: "minutes" };
    this.turnOn(until, { kind: "agent", id: agent.id, name: agent.name });
    return this.on ? "on" : "off";
  }

  /** An agent turns it off: only what it turned on itself. */
  agentOff(agentId: number): AgentAnswer {
    if (!this.on) return "was-off";
    if (!(this.by?.kind === "agent" && this.by.id === agentId)) return "not-theirs";
    this.end("person");
    return "off";
  }

  /** Something it reads changed (the battery, the monitors, the runs, the downloads, the settings): look again. */
  changed(): void {
    if (this.looking) {
      this.lookAgain = true;
      return;
    }
    this.looking = true;
    try {
      do {
        this.lookAgain = false;
        this.look();
      } while (this.lookAgain);
    } finally {
      this.looking = false;
    }
    this.publish();
  }

  close(): void {
    this.stopLid();
    if (this.on) this.release();
    this.timers.cancelSleep();
    this.listeners.clear();
  }

  private chosenUntil(): KeepAwakeUntil {
    const { length } = this.deps.settings();
    const ms = lengthMs(length);
    return ms === null || length === "until-off" ? { kind: "off" } : { kind: "time", at: Date.now() + ms, length };
  }

  /** The lid is shut and no monitor is attached: nobody can see a screen. */
  private shutAlone(): boolean {
    return this.deps.lid?.closed === true && !this.deps.monitor();
  }

  private look(): void {
    const { deps } = this;
    if (this.on && this.finished()) return this.end("ended");
    const settings = deps.settings();
    this.sleepLock.want(this.on);
    this.lidLock.want(this.on && settings.lid && deps.lid !== null);
    const shutAlone = this.shutAlone();
    if (!shutAlone) this.timers.cancelSleep();
    this.followLid(shutAlone);
    const battery = deps.battery();
    const heat = this.on && shutAlone ? deps.heat() : null;
    const fired = this.guards.check({ on: this.on, battery, shutAlone, heat, limitMs: limitMs(settings.limit) }, Date.now());
    if (fired) return this.end(fired);
    this.timers.tickWhile(this.on && shutAlone, () => this.changed());
  }

  /** Shut with nobody to see while Dashi holds the lid: locked and dark; opened (or a monitor came): the screens back. */
  private followLid(shutAlone: boolean): void {
    const dark = this.on && this.lidLock.holding && shutAlone;
    if (dark === this.darkened) return;
    // The lid option went off (here or in Settings) while shut with nobody to see: as if the lid had just closed without it.
    if (!dark && this.on && shutAlone && !this.deps.settings().lid) return this.end("person");
    this.darkened = dark;
    if (dark) this.deps.lock();
    this.deps.dark(dark);
  }

  /** A run or download it waited for is over. */
  private finished(): boolean {
    const until = this.until;
    if (until?.kind === "runs") return !until.runs.some((run) => this.deps.running(run.id));
    if (until?.kind === "downloads") {
      const going = new Set(this.deps.downloads().map((download) => download.id));
      return !until.ids.some((id) => going.has(id));
    }
    if (until?.kind === "time") return Date.now() >= until.at;
    return false;
  }

  private end(reason: OffReason): void {
    if (!this.on) return;
    const shutAlone = this.shutAlone();
    this.release();
    if (isGuard(reason)) this.deps.say(guardLine(reason, shutAlone, this.deps.settings().limit));
    if (shutAlone) this.sleepSoon();
    this.changed();
  }

  /** Off: the hold, the locks, the timers and the dark screens let go. */
  private release(): void {
    this.on = false;
    this.until = null;
    this.by = null;
    if (this.hold !== null) this.deps.holds.release(this.hold, KEEP_AWAKE_OWNER);
    this.hold = null;
    this.timers.stop();
    this.guards.reset();
    this.sleepLock.want(false);
    this.lidLock.want(false);
    if (this.darkened) {
      this.darkened = false;
      this.deps.dark(false);
    }
  }

  /** A time it waits for: looked at on the wall clock at least every minute. */
  private scheduleEnd(): void {
    const at = this.until?.kind === "time" ? this.until.at : null;
    this.timers.lookAt(at, () => {
      if (this.finished()) this.end("ended");
      else if (this.on) this.scheduleEnd();
    });
  }

  /** Asleep in a moment, if it is still off and shut with nobody to see by then. */
  private sleepSoon(): void {
    this.timers.sleepSoon(() => {
      if (!this.on && this.shutAlone()) this.deps.sleep();
    });
  }

  private build(): KeepAwakeSnapshot {
    const { deps } = this;
    return {
      on: this.on,
      until: this.until,
      by: this.by,
      settings: deps.settings(),
      lid: {
        present: deps.lid !== null,
        closed: deps.lid?.closed ?? false,
        monitor: deps.monitor(),
        held: this.lidLock.holding,
        refused: this.lidLock.refused,
        dark: this.darkened,
      },
      onBattery: deps.battery()?.discharging === true,
      runs: deps.runs(),
      downloads: deps.downloads(),
    };
  }

  private publish(): void {
    this.snapshot = this.build();
    for (const listener of [...this.listeners]) listener();
  }
}
