/**
 * Packages on a TV, drawn (model.ts): `@dashi/ui/tv`'s page with its grid, an app's page or a question in it. A shelf
 * is a glyph on a disc, as the home's tiles wear theirs; an app is its icon, the catalog's or the one it installed.
 */

import { pill, useColors } from "@dashi/ui";
import { TvDetail, TvGrid, type TvGridTile, TvPage, TvPageNote, TvQuestion, TvTyping } from "@dashi/ui/tv";
import { Svg, View } from "@mirinjs/metal";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { formatTimeBare, useClockPrefs, useMinuteClock } from "../../../../src/shared/time/index.ts";
import { useAppState, useInstalledIcon } from "../hooks.ts";
import { AppIcon } from "../parts.tsx";
import { loadRecommended } from "../recommended.tsx";
import { useServices } from "../services.ts";
import { TvPackages } from "./model.ts";
import type { TvAppRef, TvTile } from "./places.ts";

/** The glyph's share of its disc. */
const SHELF_GLYPH = 0.5;

export interface PackagesTvProps {
  /** Back from the shelves: out of Packages, which keeps running. */
  onLeave: () => void;
}

export function PackagesTv({ onLeave }: PackagesTvProps): ReactNode {
  const { store, catalog, restart } = useServices();
  const [packages] = useState(() => new TvPackages({ store, catalog, recommended: () => loadRecommended(catalog), restart, leave: onLeave }));
  useEffect(() => () => packages.close(), [packages]);
  // What is installed and which updates wait, looked for when Packages opens, as the desktop's window does.
  useEffect(() => void store.refreshInstalled().then(() => store.checkUpdates()), [store]);
  const view = useSyncExternalStore(packages.subscribe, packages.getSnapshot);
  const time = formatTimeBare(useMinuteClock(), useClockPrefs());
  const { scene } = view;
  const shows = scene.kind === "grid" && scene.note === null;
  return (
    <TvPage
      title={view.title}
      where={view.where}
      time={time}
      hint={view.hint}
      {...(shows ? { count: `${scene.at + 1} of ${scene.tiles.length}` } : {})}
      onKey={(key) => packages.key(key)}
    >
      {scene.kind === "ask" ? (
        <TvQuestion question={scene.question} lines={scene.lines} buttons={scene.buttons} at={scene.at} onPress={(index) => packages.choose(index)} />
      ) : scene.kind === "typing" ? (
        <TvTyping state={scene.typing} placeholder="Search Flathub" submit="Search" onPress={(row, column) => packages.pressKey(row, column)} />
      ) : scene.kind === "app" ? (
        <TvDetail
          picture={(size) => <Icon app={scene.page.app} url={scene.page.icon} size={size} />}
          summary={scene.page.summary}
          byline={scene.page.byline}
          status={scene.page.status ?? undefined}
          progress={scene.page.progress}
          buttons={scene.page.buttons}
          at={scene.at}
          onPress={(index) => packages.choose(index)}
          facts={scene.page.facts}
          body={scene.page.body}
        />
      ) : scene.note === null ? (
        <TvGrid tiles={scene.tiles.map(gridTile)} at={scene.at} onPress={(index) => packages.choose(index)} />
      ) : (
        <TvPageNote words={scene.note} />
      )}
    </TvPage>
  );
}

const gridTile = (tile: TvTile): TvGridTile => ({
  id: tile.id,
  name: tile.name,
  picture: (size) => (tile.kind === "app" ? <Icon app={tile.app} url={tile.app.icon} size={size} /> : <Shelf glyph={tile.glyph} size={size} />),
});

/** A shelf has no icon: its glyph on a disc, as the home's tiles and Files' drives wear theirs. */
function Shelf({ glyph, size }: { glyph: string; size: number }): ReactNode {
  const colors = useColors();
  return (
    <View style={{ width: size, height: size, borderRadius: pill(size), alignItems: "center", justifyContent: "center", backgroundColor: colors.button }}>
      <Svg markup={glyph} size={size * SHELF_GLYPH} color={colors.text} />
    </View>
  );
}

/** An app's icon: the catalog's where it gave one, else the file the app installed (found off the render path). */
function Icon({ app, url, size }: { app: TvAppRef; url: string | null; size: number }): ReactNode {
  const state = useAppState(app.id);
  const installed = state.kind === "open" || state.kind === "update" ? state.installed : null;
  return installed && url === null ? <InstalledIcon app={installed} name={app.name} size={size} /> : <AppIcon url={url} name={app.name} size={size} />;
}

function InstalledIcon({ app, name, size }: { app: { id: string; installation: "user" | "system" }; name: string; size: number }): ReactNode {
  const icon = useInstalledIcon(app);
  return <AppIcon file={icon.file} url={icon.url} name={name} size={size} />;
}
