/**
 * The TV's login screen and lock at work: keys in, scenes.ts's steps run, what they do told to the host. Two keys in one
 * frame both count, so what is live is kept beside what is drawn. With no key for `IDLE_MS` it goes back to rest and
 * forgets what was typed; not while a password is being checked.
 */

import type { WindowKeyInfo } from "@mirinjs/metal";
import { useEffect, useRef, useState } from "react";
import { type AccessSwitch, nextTextSize } from "../../sign-in/access.tsx";
import type { PowerAction } from "../../sign-in/index.ts";
import type { TvLoginProps } from "../types.ts";
import { useArmed } from "./armed.ts";
import { entryOnSubmit, entryStart, type Ways } from "./entry.ts";
import { useIdle } from "./idle.ts";
import { tvKeyOf } from "./key-of.ts";
import { centresOf, SHOWN, TV, windowStart } from "./measures.ts";
import { carryOut, worldOf } from "./panel.tsx";
import { REST, type Rows, type SceneEffect, type SceneState, settled, step, type World } from "./scenes.ts";
import type { TvKey } from "./types.ts";

/** A minute is long enough to find a password, and short enough that a half-typed one isn't left on the screen. */
export const IDLE_MS = 60_000;

/** The screen's own buttons, left to right. */
export type SystemItem = "textSize" | AccessSwitch | Exclude<PowerAction, "sleep">;
/** No Sleep: a Mac asleep doesn't hear a Bluetooth remote. */
export const systemItems = (switches: readonly AccessSwitch[]): SystemItem[] => ["textSize", ...switches, "restart", "shutdown"];

function rowsOf({ people, home, access }: TvLoginProps, person: number): Rows {
  const first = windowStart(people.length, person, SHOWN.faces);
  const faces = centresOf(Math.min(people.length, SHOWN.faces), TV.face.pitch);
  const tiles = home.tiles.slice(0, SHOWN.tiles);
  const pitch = TV.tile.width + TV.tile.gap;
  return {
    // Those past the window's ends are still a step away.
    people: people.map((_, index) => ({ index, x: (faces[0] ?? 0) + (index - first) * TV.face.pitch })),
    home: centresOf(tiles.length, pitch).flatMap((x, index) => (tiles[index]?.acts ? [{ index, x }] : [])),
    system: centresOf(systemItems(access.switches).length, pitch).map((x, index) => ({ index, x })),
  };
}

export interface TvControl {
  state: SceneState;
  /** What the person signing in can answer with. */
  ways: Ways;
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
  const [armed, setArmed] = useArmed<SystemItem>();
  const index = props.people.findIndex((person) => person.key === props.chosen);
  const person = state.scene === "people" && state.at.row === "people" ? state.at.index : Math.max(0, index);
  const ways: Ways = { pin: props.people[index]?.pin === true, password: true };
  const busy = props.phase === "busy";

  const put = (next: SceneState): void => {
    live.current = next;
    setState(next);
  };
  const pressed = useIdle(state.scene !== "rest" && !busy, IDLE_MS, () => {
    typed.current = "";
    props.onChangeText("");
    put(REST);
  });
  useRingAfter(props.phase, ways, live, put);

  const effects = useEffects(props, armed, setArmed, typed);
  const world = (): World => ({
    ...worldOf(typed.current, { ways, busy }),
    rows: rowsOf(props, person),
    chosen: index < 0 ? null : index,
    pins: props.people.map((each) => each.pin === true),
  });
  const run = (from: SceneState, key: TvKey): void => {
    pressed();
    const next = step(from, key, world());
    put(next.state);
    if (next.effect) effects(next.effect);
  };
  const onKey = (key: WindowKeyInfo): void => {
    const read = tvKeyOf(key);
    if (read.kind === "move" || read.kind === "back") setArmed(null);
    run(live.current, read);
  };
  return { state: settled(state, world()), ways, person, armed, onKey, onPress: (at) => run(at, { kind: "choose", held: false }) };
}

/** After a wrong answer the ring is where it began; after a failure, on the key that starts over. */
function useRingAfter(phase: TvLoginProps["phase"], ways: Ways, live: { current: SceneState }, put: (state: SceneState) => void): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change of phase moves the ring
  useEffect(() => {
    const now = live.current;
    if (now.scene !== "entry") return;
    // Wrong with the password stays with the password.
    if (phase === "wrong") put({ scene: "entry", entry: entryStart({ ...ways, pin: ways.pin && now.entry.by === "pin" }) });
    if (phase === "failed") put({ scene: "entry", entry: entryOnSubmit(now.entry) });
  }, [phase]);
}

function useEffects(
  props: TvLoginProps,
  armed: SystemItem | null,
  setArmed: (item: SystemItem | null) => void,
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
  return (effect) => {
    switch (effect.kind) {
      case "person": {
        const person = props.people[effect.index];
        carryOut({ kind: "clear" }, typed, props);
        return person ? props.onChoose(person.key) : undefined;
      }
      case "tile": {
        const tile = home.tiles[effect.index];
        return tile ? home.onAct(tile.id) : undefined;
      }
      case "system": {
        const item = systemItems(access.switches)[effect.index];
        return item ? system(item) : undefined;
      }
      default:
        return carryOut(effect, typed, props);
    }
  };
}
