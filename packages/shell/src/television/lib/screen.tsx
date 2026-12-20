/** The TV's home with what it shows (@dashi/ui/tv draws it): the clock, the house, what plays, the apps, the settings. */

import { fileURLToPath } from "node:url";
import { type Home, tilesShown } from "@dashi/home";
import { useTextSize } from "@dashi/ui";
import { TV_TEXT_SIZE, type TvApp, TvHome, type TvPlaying } from "@dashi/ui/tv";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import type { Entry } from "../../shared/app-entries/index.ts";
import { AppIcon } from "../../shared/apps/index.ts";
import { formatLongDay, useClockPrefs, useMinuteClock, usesHour24 } from "../../shared/time/index.ts";
import { lockTime, useClockDisplay, type WidgetHub } from "../../widgets/index.ts";
import { greetingAt } from "./greeting.ts";
import type { MainScreen } from "./main-screen.ts";
import type { TvSettings } from "./settings/model.ts";
import type { HomeSignals } from "./signals.ts";
import type { TvWindows } from "./windows.ts";

export type MediaSource = Pick<WidgetHub["media"], "subscribe" | "getSnapshot" | "command">;

export interface TelevisionScreenProps {
  /** The screen's size when the home came up. */
  size: { width: number; height: number };
  /** The main screen as it changes; its size wins over `size`. */
  screens?: Pick<MainScreen, "subscribe" | "getSnapshot"> | undefined;
  signals: Pick<HomeSignals, "subscribe" | "getSnapshot">;
  /** The app the person left for the home, as its window names it. */
  from?: string | undefined;
  person: { name: Promise<string>; picture?: string | undefined };
  home: Home;
  media: MediaSource;
  apps: () => readonly Entry[];
  windows: Pick<TvWindows, "subscribe" | "getSnapshot">;
  settings: Pick<TvSettings, "subscribe" | "getSnapshot" | "step">;
  /** The app a window belongs to. */
  installedApp: (appId: string) => Entry | undefined;
  onApp: (entry: Entry) => void;
  onCloseApp: (entry: Entry) => void;
  onPower: (what: "restart" | "shutdown") => void;
}

/** A cover that is a file here; one on the web is not fetched for this. */
function coverPath(art: string): string | undefined {
  if (!art.startsWith("file://")) return undefined;
  try {
    return fileURLToPath(art);
  } catch {
    return undefined;
  }
}

function usePlaying(media: MediaSource): TvPlaying | null {
  const shown = useSyncExternalStore(media.subscribe, media.getSnapshot);
  return shown && { title: shown.title, by: shown.artist || shown.name, playing: shown.playing, art: coverPath(shown.art) };
}

function useName({ name }: TelevisionScreenProps["person"]): string {
  const [known, setKnown] = useState("");
  useEffect(() => {
    let here = true;
    void name.then((value) => here && setKnown(value));
    return () => {
      here = false;
    };
  }, [name]);
  return known;
}

const NO_SCREENS: Pick<MainScreen, "subscribe" | "getSnapshot"> = { subscribe: () => () => {}, getSnapshot: () => null };

/** The size to lay the home out for: the main screen's now, once it is known. */
function useScreenSize({ size, screens = NO_SCREENS }: TelevisionScreenProps): { width: number; height: number } {
  const frame = useSyncExternalStore(screens.subscribe, screens.getSnapshot)?.frame;
  return frame ? { width: frame.width, height: frame.height } : size;
}

export function TelevisionScreen(props: TelevisionScreenProps): ReactNode {
  const { home, media, installedApp, settings } = props;
  const size = useScreenSize(props);
  const now = useMinuteClock();
  const prefs = useClockPrefs();
  const name = useName(props.person);
  const { called, opening, listening } = useSyncExternalStore(props.signals.subscribe, props.signals.getSnapshot);
  const windows = useSyncExternalStore(props.windows.subscribe, props.windows.getSnapshot);
  // As they were when the home came up: opening one doesn't move them under the ring.
  const [listed] = useState(props.apps);
  const running = new Set(windows.flatMap((window) => installedApp(window.appId)?.id ?? []));
  const entryOf = (id: string): Entry | undefined => listed.find((each) => each.id === id);
  const apps = listed.map(
    (entry): TvApp => ({
      id: entry.id,
      name: entry.name,
      running: running.has(entry.id),
      opening: opening === entry.id,
      icon: (size) => <AppIcon source={entry.icon} style={{ width: size, height: size }} />,
    }),
  );
  return (
    <TvHome
      size={size}
      called={called}
      from={props.from === undefined ? undefined : installedApp(props.from)?.id}
      textSize={Math.min(TV_TEXT_SIZE.most, Math.max(TV_TEXT_SIZE.least, useTextSize()))}
      day={formatLongDay(now, prefs)}
      time={lockTime(now.getTime(), usesHour24(prefs))}
      display={useClockDisplay()}
      person={{ name, picture: props.person.picture }}
      greeting={greetingAt(now.getHours(), name)}
      home={{ tiles: tilesShown(useSyncExternalStore(home.subscribe, home.get)), onAct: home.act }}
      playing={usePlaying(media)}
      onPlayer={(act) => void media.command(act === "playPause" ? "PlayPause" : act === "next" ? "Next" : "Previous").catch(() => {})}
      apps={apps}
      onApp={(id) => {
        const entry = entryOf(id);
        if (entry) props.onApp(entry);
      }}
      onCloseApp={(id) => {
        const entry = entryOf(id);
        if (entry) props.onCloseApp(entry);
      }}
      settings={useSyncExternalStore(settings.subscribe, settings.getSnapshot)}
      onSetting={(id, step) => settings.step(id, step)}
      onPower={props.onPower}
      listening={listening}
    />
  );
}
