/** The TV's home at work: keys in, home-scenes.ts's steps run, what was chosen told to the host. */

import type { WindowKeyInfo } from "@mirinjs/metal";
import { useEffect, useRef, useState } from "react";
import type { TvHomeButton, TvHomeProps, TvPlayerAct } from "../types.ts";
import { useArmed } from "./armed.ts";
import { type HomePlace, type HomeRows, type HomeState, homeAwake, homeSettled, homeStep } from "./home-scenes.ts";
import { useIdle } from "./idle.ts";
import { tvKeyOf } from "./key-of.ts";
import { SHOWN, TV, windowStart } from "./measures.ts";
import type { Stop } from "./rows.ts";
import { SETTINGS_START, settingsSettled } from "./settings-scenes.ts";

/** Left alone for this long the home is a picture and a clock again. */
export const HOME_IDLE_MS = 180_000;

export const PLAYER_ACTS: readonly TvPlayerAct[] = ["previous", "playPause", "next"];
export const HOME_BUTTONS: readonly TvHomeButton[] = ["settings", "restart", "shutdown"];

const TILE_PITCH = TV.tile.width + TV.tile.gap;

const tileStops = (tiles: TvHomeProps["home"]["tiles"], first: number): Stop[] =>
  tiles.slice(first, first + SHOWN.tiles).flatMap((tile, offset) => (tile.acts ? [{ index: first + offset, x: offset * TILE_PITCH + TV.tile.width / 2 }] : []));

/** Where the ring can stop; `app` is the one the row of apps is centred on, `onApp`: the ring is there, so an app that runs can be closed. */
export function homeRows({ home, playing, apps }: Pick<TvHomeProps, "home" | "playing" | "apps">, app: number, onApp = false): HomeRows {
  const firstApp = windowStart(apps.length, app, SHOWN.apps);
  const disc = TV.player.disc + TV.tile.gap;
  const appX = (index: number): number => (index - firstApp + 0.5) * TV.app.pitch;
  return {
    home: tileStops(home.tiles, 0),
    more: tileStops(home.tiles, SHOWN.tiles),
    player: playing ? PLAYER_ACTS.map((_, index) => ({ index, x: TV.row - (PLAYER_ACTS.length - index) * disc + TV.player.disc / 2 })) : [],
    apps: apps.map((_, index) => ({ index, x: appX(index) })),
    close: onApp && apps[app]?.running ? [{ index: app, x: appX(app) }] : [],
    buttons: HOME_BUTTONS.map((_, index) => ({ index, x: index * TILE_PITCH + TV.tile.width / 2 })),
  };
}

export interface TvHomeControl {
  state: HomeState;
  /** The first app that shows. */
  firstApp: number;
  armed: TvHomeButton | null;
  onKey: (key: WindowKeyInfo) => void;
  /** A pointer on something: the ring goes there and it is chosen. */
  onPress: (at: HomePlace) => void;
  /** A pointer on a section of the settings. */
  onSection: (section: number) => void;
  /** A pointer on a line of the settings: the ring goes there and it changes as Right would. */
  onLine: (section: number, line: number) => void;
}

/** Where the ring starts: on the app the person left, when it is one of the apps; else as the home wakes. */
export function homeStart(props: Pick<TvHomeProps, "home" | "playing" | "apps" | "from">): { state: HomeState; app: number } {
  const left = props.from === undefined ? -1 : props.apps.findIndex((each) => each.id === props.from);
  if (left < 0) return { state: homeAwake(homeRows(props, 0)), app: 0 };
  return { state: { scene: "home", at: { row: "apps", index: left } }, app: left };
}

export function useTvHome(props: TvHomeProps): TvHomeControl {
  const [start] = useState(() => homeStart(props));
  const [state, setState] = useState<HomeState>(start.state);
  const [app, setApp] = useState(start.app);
  // Two keys in one frame both count: what is live is kept beside what is drawn.
  const live = useRef({ state, app });
  const [armed, setArmed] = useArmed<TvHomeButton>();

  const put = (next: HomeState): void => {
    live.current.state = next;
    setState(next);
    if (next.scene !== "home" || next.at.row !== "apps") return;
    live.current.app = next.at.index;
    setApp(next.at.index);
  };
  const pressed = useIdle(state.scene !== "rest", HOME_IDLE_MS, () => put({ scene: "rest" }));

  // biome-ignore lint/correctness/useExhaustiveDependencies: only a call wakes it
  useEffect(() => {
    if (live.current.state.scene === "rest") put(homeAwake(homeRows(props, live.current.app)));
    pressed();
  }, [props.called]);

  const button = (what: TvHomeButton): void => {
    if (what === "settings") return put({ scene: "settings", at: SETTINGS_START });
    if (armed !== what) return setArmed(what);
    setArmed(null);
    props.onPower(what);
  };
  const choose = ({ row, index }: HomePlace): void => {
    if (row === "player") return props.onPlayer(PLAYER_ACTS[index] ?? "playPause");
    if (row === "buttons") return button(HOME_BUTTONS[index] ?? "settings");
    const id = row === "apps" || row === "close" ? props.apps[index]?.id : props.home.tiles[index]?.id;
    if (id !== undefined) (row === "apps" ? props.onApp : row === "close" ? props.onCloseApp : props.home.onAct)(id);
  };
  const change = (section: number, line: number, step: 1 | -1): void => {
    const setting = props.settings[section]?.lines[line];
    if (setting?.acts) props.onSetting(setting.id, step);
  };
  const onKey = (key: WindowKeyInfo): void => {
    pressed();
    const read = tvKeyOf(key);
    if (read.kind === "move" || read.kind === "back") setArmed(null);
    const now = live.current.state;
    const onApp = now.scene === "home" && (now.at.row === "apps" || now.at.row === "close");
    const next = homeStep(now, read, homeRows(props, live.current.app, onApp), props.settings);
    put(next.state);
    if (next.chosen) choose(next.chosen);
    if (next.setting) change(next.setting.section, next.setting.line, next.setting.step);
  };
  const onPress = (at: HomePlace): void => {
    pressed();
    put({ scene: "home", at });
    choose(at);
  };
  const onSection = (section: number): void => {
    pressed();
    put({ scene: "settings", at: { section, line: 0, inLines: false } });
  };
  const onLine = (section: number, line: number): void => {
    pressed();
    put({ scene: "settings", at: { section, line, inLines: true } });
    change(section, line, 1);
  };
  // As it can be drawn: an app that was just closed has no Close to hold the ring.
  const drawn =
    state.scene === "settings"
      ? { scene: "settings" as const, at: settingsSettled(state.at, props.settings) }
      : homeSettled(state, homeRows(props, app, state.scene === "home" && state.at.row === "close"));
  return { state: drawn, onSection, onLine, firstApp: windowStart(props.apps.length, app, SHOWN.apps), armed, onKey, onPress };
}
