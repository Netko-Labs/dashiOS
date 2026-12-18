/**
 * Keep Awake in the launcher (docs/actions.md), the registry's `keep-awake`
 * source: "Keep Awake" turns it on for the length Settings chose, "Keep Awake
 * for an Hour" for an hour, and "Turn Off Keep Awake" lets the computer sleep
 * as set. Found by "caffeine", "coffee", "awake", "sleep" and "lid" too. The
 * person's alone: agents have their own tool, keep_awake, which never
 * touches the person's Keep Awake (agents/desktop/keep-awake.ts).
 */

import { type ActionDef, type ActionSource, ok, ready } from "../actions/index.ts";
import type { KeepAwakeSource } from "./types.ts";

export const KEEP_AWAKE_ADDRESSES = { on: "dashi://keep-awake/on", hour: "dashi://keep-awake/hour", off: "dashi://keep-awake/off" } as const;

const WORDS = ["keep awake", "caffeine", "coffee", "awake", "stay awake", "no sleep", "insomnia", "sleep", "lid"];

const base = {
  description: "",
  properties: {},
  scope: null,
  readOnly: false,
  destructive: false,
  who: "person" as const,
  source: "keep-awake",
  kind: "run" as const,
};

export function keepAwakeActions(source: KeepAwakeSource): ActionDef[] {
  const { actions } = source;
  return [
    {
      ...base,
      address: KEEP_AWAKE_ADDRESSES.on,
      title: "Keep Awake",
      description: "The computer doesn't sleep by itself, and the screen doesn't dim or lock, for as long as Settings says",
      keywords: { en: WORDS },
      place: { pane: "battery", row: "keep-awake" },
      check: () =>
        ready(async () => {
          actions.turnOn(null);
          return ok("Keep Awake is on.");
        }),
    },
    {
      ...base,
      address: KEEP_AWAKE_ADDRESSES.hour,
      title: "Keep Awake for an Hour",
      keywords: { en: [...WORDS, "an hour", "one hour"] },
      check: () =>
        ready(async () => {
          actions.turnOn({ kind: "time", at: Date.now() + 3_600_000, length: "hour" });
          return ok("Keep Awake is on for an hour.");
        }),
    },
    {
      ...base,
      address: KEEP_AWAKE_ADDRESSES.off,
      title: "Turn Off Keep Awake",
      keywords: { en: [...WORDS, "allow sleep", "let it sleep"] },
      check: () =>
        ready(async () => {
          if (!source.getSnapshot().on) return ok("Keep Awake was off.");
          actions.turnOff();
          return ok("Keep Awake is off: the computer sleeps as set.");
        }),
    },
  ];
}

/** The actions as the registry's `keep-awake` source: they never change (each reads Keep Awake as it runs). */
export function keepAwakeSource(source: KeepAwakeSource): ActionSource {
  const actions = keepAwakeActions(source);
  return { id: "keep-awake", actions: () => actions };
}
