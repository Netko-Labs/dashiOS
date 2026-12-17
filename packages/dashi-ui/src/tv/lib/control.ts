/**
 * The TV's login screen at work: keys in, scenes.ts's steps run, what they do told to the host. Two keys in one frame
 * both count, so what is live is kept beside what is drawn. With no key for `IDLE_MS` it goes back to rest and forgets
 * what was typed; not while a password is being checked.
 */

import type { WindowKeyInfo } from "@mirinjs/metal";
import { useCallback, useEffect, useRef, useState } from "react";
import { keyInputFor } from "../../keys.ts";
import { type AccessSwitch, nextTextSize } from "../../sign-in/access.tsx";
import { POWER_CONFIRM_MS, type PowerAction } from "../../sign-in/index.ts";
import type { TvLoginProps } from "../types.ts";
import { KEYS_START, onSubmit } from "./keys-grid.ts";
import { centresOf, TV, windowStart } from "./measures.ts";
import { REST, type Rows, type SceneEffect, type SceneState, step, type World } from "./scenes.ts";
import type { Direction, TvKey } from "./types.ts";

/** A minute is long enough to find a password, and short enough that a half-typed one isn't left on the screen. */
export const IDLE_MS = 60_000;

const DIRECTIONS: Readonly<Record<string, Direction>> = { up: "up", down: "down", left: "left", right: "right" };

export function tvKeyOf(key: WindowKeyInfo): TvKey {
  const direction = key.ctrl || key.alt || key.meta ? undefined : DIRECTIONS[key.key];
  if (direction) return { kind: "move", direction };
  const input = keyInputFor(key);
  if (input?.kind === "enter") return { kind: "choose", held: key.repeat };
  if (input?.kind === "escape") return { kind: "back", held: key.repeat };
  if (input?.kind === "backspace") return { kind: "backspace" };
  return input?.kind === "text" ? input : { kind: "other" };
}

/** The screen's own buttons, left to right. */
export type SystemItem = "textSize" | AccessSwitch | Exclude<PowerAction, "sleep">;
/** No Sleep: a Mac asleep doesn't hear a Bluetooth remote. */
export const systemItems = (switches: readonly AccessSwitch[]): SystemItem[] => ["textSize", ...switches, "restart", "shutdown"];

function rowsOf({ people, home, access }: TvLoginProps, person: number): Rows {
  const first = windowStart(people.length, person, TV.face.shown);
  const faces = centresOf(Math.min(people.length, TV.face.shown), TV.face.pitch);
  const tiles = home.tiles.slice(0, TV.tile.shown);
  const pitch = TV.tile.width + TV.tile.gap;
  return {
    // Those past the window's ends are still a step away.
    people: people.map((_, index) => ({ index, x: (faces[0] ?? 0) + (index - first) * TV.face.pitch })),
    home: centresOf(tiles.length, pitch).flatMap((x, index) => (tiles[index]?.acts ? [{ index, x }] : [])),
    system: centresOf(systemItems(access.switches).length, pitch).map((x, index) => ({ index, x })),
  };
}

/** Restart and Shut Down wait for a second press. */
function useArmed(): [SystemItem | null, (item: SystemItem | null) => void] {
  const [armed, setArmed] = useState<SystemItem | null>(null);
  useEffect(() => {
    if (armed === null) return;
    const timer = setTimeout(() => setArmed(null), POWER_CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [armed]);
  return [armed, setArmed];
}

/** Back to rest when nobody has pressed a key for a while; gives what says one was pressed. */
function useIdle(waiting: boolean, onIdle: () => void): () => void {
  const [pressed, setPressed] = useState(0);
  const idle = useRef(onIdle);
  idle.current = onIdle;
  // biome-ignore lint/correctness/useExhaustiveDependencies: every key starts the wait again
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => idle.current(), IDLE_MS);
    return () => clearTimeout(timer);
  }, [waiting, pressed]);
  return useCallback(() => setPressed((count) => count + 1), []);
}

export interface TvControl {
  state: SceneState;
  /** The face the row of people is centred on. */
  person: number;
  armed: SystemItem | null;
  onKey: (key: WindowKeyInfo) => void;
  /** A pointer on something: the ring goes there and it is chosen. */
  onPress: (at: SceneState) => void;
}

export function useTvLogin(props: TvLoginProps): TvControl {
  const [state, setState] = useState<SceneState>(REST);
  const live = useRef(state);
  const typed = useRef(props.value);
  typed.current = props.value;
  const [armed, setArmed] = useArmed();
  const index = props.people.findIndex((person) => person.key === props.chosen);
  const chosen = index < 0 ? null : index;
  const person = state.scene === "people" && state.at.row === "people" ? state.at.index : (chosen ?? 0);

  const put = (next: SceneState): void => {
    live.current = next;
    setState(next);
  };
  const type = (text: string): void => {
    typed.current = text;
    props.onChangeText(text);
  };
  const pressed = useIdle(state.scene !== "rest" && props.phase !== "busy", () => {
    type("");
    put(REST);
  });
  useRingAfter(props.phase, live, put);

  const effects = useEffects(props, armed, setArmed, type, typed);
  const world = (): World => ({ rows: rowsOf(props, person), chosen, typed: typed.current !== "", busy: props.phase === "busy" });
  const onKey = (key: WindowKeyInfo): void => {
    pressed();
    const read = tvKeyOf(key);
    if (read.kind === "move" || read.kind === "back") setArmed(null);
    const next = step(live.current, read, world());
    put(next.state);
    if (next.effect) effects(next.effect);
  };
  const onPress = (at: SceneState): void => {
    pressed();
    const next = step(at, { kind: "choose", held: false }, world());
    put(next.state);
    if (next.effect) effects(next.effect);
  };
  return { state, person, armed, onKey, onPress };
}

/** After a wrong password the ring is at the first letter again; after a failure, on the Sign In that starts over. */
function useRingAfter(phase: TvLoginProps["phase"], live: { current: SceneState }, put: (state: SceneState) => void): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change of phase moves the ring
  useEffect(() => {
    if (live.current.scene !== "keys") return;
    if (phase === "wrong") put({ scene: "keys", keys: KEYS_START });
    if (phase === "failed") put({ scene: "keys", keys: onSubmit(live.current.keys) });
  }, [phase]);
}

function useEffects(
  props: TvLoginProps,
  armed: SystemItem | null,
  setArmed: (item: SystemItem | null) => void,
  type: (text: string) => void,
  typed: { current: string },
): (effect: SceneEffect) => void {
  const { access, home } = props;
  const system = (item: SystemItem): void => {
    if (item === "textSize") return access.onChange({ textSize: nextTextSize(access.choices.textSize) });
    if (item !== "restart" && item !== "shutdown") return access.onChange({ [item]: !access.choices[item] });
    if (armed !== item) return setArmed(item);
    setArmed(null);
    props.onPower(item);
  };
  const choosePerson = (index: number): void => {
    const person = props.people[index];
    type("");
    if (person) props.onChoose(person.key);
  };
  return (effect) => {
    switch (effect.kind) {
      case "type":
        return type(typed.current + effect.text);
      case "erase":
        return type([...typed.current].slice(0, -1).join(""));
      case "submit":
        return props.onSubmit();
      case "person":
        return choosePerson(effect.index);
      case "tile": {
        const tile = home.tiles[effect.index];
        return tile ? home.onAct(tile.id) : undefined;
      }
      case "system": {
        const item = systemItems(access.switches)[effect.index];
        return item ? system(item) : undefined;
      }
    }
  };
}
