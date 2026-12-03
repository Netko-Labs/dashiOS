/**
 * Andon's lamps under one key (design.html AN-1 to AN-4; andon.ts chooses them): each a picture behind the key, faded
 * in and out on its own as the design's motion table says: the pointer's white lights in 120 ms (ease out) and goes
 * out in 180 ms (ease in); the window in front's colour rises in 220 ms, 40 ms after the old one starts going (180 ms);
 * attention lights in 220 ms, breathes three times on the one heartbeat every breathing thing shares (BREATH, mirin's
 * `pulse` on the wall clock's time: M3, D1193) and then holds until the window is seen, never a loop. Under Reduce
 * Motion every change is at once and attention is steady from the start.
 */

import { BREATH, CURVE, useDark } from "@dashi/ui";
import { Image, useWindowGlass, View } from "@mirinjs/metal";
import { useEffect, useRef, useState } from "react";
import { pictureFile } from "../../shared/icons/index.ts";
import { useHostAbilities } from "../../shared/metal/index.ts";
import { type AndonPlace, type KeyState, keyLamps, type Lamp, type LampClip, lampPicture } from "./andon.ts";

/** The motion table (design.html "Andon's glow"), in ms. */
export const ANDON_MOTION = {
  pointerIn: 120,
  pointerOut: 180,
  frontIn: 220,
  frontOut: 180,
  frontDelay: 40,
  /** Attention lights, then breathes this many of the heartbeat's breaths (BREATH) before it holds. */
  attentionIn: 220,
  breaths: 3,
} as const;

const FRAME_MS = 16;

/** Reduce Motion, as the shell knows it (boot connects it). */
let reduceMotion: () => boolean = () => false;

export function setAndonMotion(reduce: () => boolean): void {
  reduceMotion = reduce;
}

type Step = readonly [to: number, ms: number, curve: (t: number) => number];

/** Where `steps` have got `elapsed` ms after starting at `begin`, and whether they are done. */
export function stepsAt(begin: number, steps: readonly Step[], elapsed: number): { value: number; done: boolean } {
  let left = elapsed;
  let at = begin;
  for (const [to, ms, curve] of steps) {
    if (left < ms) return { value: at + (to - at) * curve(left / ms), done: false };
    left -= ms;
    at = to;
  }
  return { value: at, done: true };
}

/** A value walked over the frames along `steps` whenever `key` changes; at once under Reduce Motion and when first drawn. */
function useSteps(key: string, steps: readonly Step[]): number {
  const final = steps.at(-1)?.[0] ?? 0;
  const [value, setValue] = useState(final);
  const current = useRef(final);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` names the motion; its steps are read when it starts.
  useEffect(() => {
    if (reduceMotion() || current.current === final) {
      current.current = final;
      setValue(final);
      return;
    }
    const start = Date.now();
    const begin = current.current;
    const timer = setInterval(() => {
      const now = stepsAt(begin, steps, Date.now() - start);
      current.current = now.value;
      setValue(now.value);
      if (now.done) clearInterval(timer);
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [key]);
  return value;
}

/** How lit one role's lamp is: its fade in or out, or attention's breaths. */
function useLampLevel(role: Lamp["role"], on: boolean): number {
  const m = ANDON_MOTION;
  const hold = (t: number): number => (t >= 1 ? 1 : 0);
  let steps: Step[];
  if (!on) steps = [[0, role === "front" ? m.frontOut : m.pointerOut, CURVE.in]];
  else if (role === "pointer") steps = [[1, m.pointerIn, CURVE.out]];
  else if (role === "front")
    steps = [
      [0, m.frontDelay, hold],
      [1, m.frontIn, CURVE.out],
    ];
  else steps = [[1, m.attentionIn, CURVE.out]];
  return useSteps(`${role}:${on}`, steps);
}

/** Whether a lamp that asks is breathing now: for its first `breaths` breaths after it lights, never under Reduce Motion. */
function useBreathing(asks: boolean): boolean {
  const [breathing, setBreathing] = useState(false);
  useEffect(() => {
    if (!asks || reduceMotion()) return setBreathing(false);
    setBreathing(true);
    const timer = setTimeout(() => setBreathing(false), ANDON_MOTION.breaths * BREATH.periodMs);
    return () => clearTimeout(timer);
  }, [asks]);
  return breathing;
}

/** One role's lamp under a key of `side`, kept while it fades out. */
function RoleLamp({
  kind,
  lamps,
  side,
  place,
  clip,
}: {
  kind: Lamp["role"];
  lamps: readonly Lamp[];
  side: number;
  place: AndonPlace;
  clip?: LampClip | undefined;
}) {
  const mode = useDark() ? "dark" : "light";
  const solid = !useWindowGlass().available;
  const now = lamps.find((lamp) => lamp.role === kind);
  const last = useRef<Lamp | null>(null);
  if (now) last.current = now;
  const level = useLampLevel(kind, now !== undefined);
  const asking = useBreathing(kind === "attention" && now !== undefined);
  const { pulse } = useHostAbilities();
  const breathing = asking && pulse;
  const lamp = now ?? last.current;
  if (!lamp || level <= 0.001) return null;
  const picture = lampPicture(lamp, side, mode, solid, clip);
  const source = pictureFile(`lamp-${place}-${kind}-${mode}${solid ? "-solid" : ""}`, picture.svg);
  return (
    <View
      {...(breathing ? { pulse: BREATH } : {})}
      style={{ position: "absolute", left: picture.x, top: picture.y, width: picture.width, height: picture.height }}
    >
      <Image source={source} style={{ width: picture.width, height: picture.height, opacity: level }} />
    </View>
  );
}

export interface KeyLampsProps {
  state: KeyState;
  place: AndonPlace;
  /** The key's side (the Dock's tile, the taskbar's plate), in points; the lamps are laid from its top left. */
  side: number;
  /** The app's own colour (its tile's; another maker's glow), or null. */
  colour: string | null;
  /** The panel the lamps lie in, from the key's top left: a lamp reaching into its rounded corners is cut to it. */
  clip?: LampClip | undefined;
}

/** Every lamp of one key, each fading on its own; drawn behind the key (the caller places it under the icons). */
export function KeyLamps({ state, place, side, colour, clip }: KeyLampsProps) {
  const lamps = keyLamps(state, place, useDark() ? "dark" : "light", colour);
  return (
    <View style={{ position: "absolute", left: 0, top: 0, width: side, height: side }}>
      <RoleLamp kind="front" lamps={lamps} side={side} place={place} clip={clip} />
      <RoleLamp kind="attention" lamps={lamps} side={side} place={place} clip={clip} />
      <RoleLamp kind="pointer" lamps={lamps} side={side} place={place} clip={clip} />
    </View>
  );
}
