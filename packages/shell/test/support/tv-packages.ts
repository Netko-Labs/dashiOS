/** Packages on a TV in tests: a store that only records, a catalog that answers at once, and the remote's keys. */

import type { TvKey } from "@dashi/ui/tv";
import type { SoftwareState } from "../../apps/software/lib/store.ts";
import { TvPackages, type TvPackagesView } from "../../apps/software/lib/tv/model.ts";
import { type AppDetails, type AppSummary, CatalogError, type InstalledApp } from "../../src/shared/software/index.ts";

export const MOVE = (direction: "up" | "down" | "left" | "right"): TvKey => ({ kind: "move", direction });
export const CENTER: TvKey = { kind: "choose", held: false };
export const BACK: TvKey = { kind: "back", held: false };

const summary = (id: string, name: string): AppSummary => ({
  id,
  name,
  summary: `${name}, in a line`,
  developer: "Its makers",
  icon: `https://dl.flathub.org/${id}.png`,
  verified: true,
  category: null,
  license: "GPL-3.0-or-later",
  installsLastMonth: 1200,
  updatedAt: null,
});
const details = (id: string, name: string, more: Partial<AppDetails> = {}): AppDetails => ({
  ...summary(id, name),
  description: ["What it is, at length."],
  screenshots: [],
  homepage: null,
  version: "3.0.21",
  released: Date.UTC(2026, 10, 3) / 1000,
  runtime: null,
  eol: false,
  downloadSize: 1000,
  installedSize: 310_000_000,
  categories: [],
  releases: [],
  permissions: null,
  ...more,
});
export const installedApp = (id: string, name: string, installation: "user" | "system" = "user"): InstalledApp => ({
  id,
  name,
  version: "3.0.20",
  branch: "stable",
  arch: "aarch64",
  origin: "flathub",
  installation,
  size: 200_000_000,
  summary: `${name}, installed`,
});

const APPS = [summary("org.videolan.VLC", "VLC"), summary("io.mpv.Mpv", "mpv"), summary("org.gnome.Maps", "Maps")];

/** Packages with a store that only records, and a catalog that answers at once (or not at all: `offline`). */
export function packages({ offline = false, far = false }: { offline?: boolean; far?: boolean } = {}) {
  const said: string[] = [];
  const hearing = new Set<() => void>();
  let state: SoftwareState = {
    hasFlatpak: true,
    hasPackageKit: true,
    installed: [],
    installedError: null,
    appUpdates: [],
    appUpdatesError: null,
    system: { updates: [], restartCauses: [] },
    systemError: null,
    checking: false,
    checkedAt: 0,
    restartNeeded: false,
    operations: [],
    failure: null,
  };
  const set = (patch: Partial<SoftwareState>): void => {
    state = { ...state, ...patch };
    for (const listener of [...hearing]) listener();
  };
  const answer = <T>(value: T): Promise<{ value: T; stale: boolean }> =>
    offline ? Promise.reject(new CatalogError("offline", "No network")) : Promise.resolve({ value, stale: false });
  const tv = new TvPackages({
    store: {
      subscribe: (listener) => {
        hearing.add(listener);
        return () => hearing.delete(listener);
      },
      getSnapshot: () => state,
      install: (id) => void said.push(`install ${id}`),
      remove: (app) => void said.push(`remove ${app.id}`),
      updateApp: (installation, app) => void said.push(`update ${installation} ${app?.id ?? "*"}`),
      updateSystem: () => void said.push("update system"),
      cancel: (key) => void said.push(`cancel ${key}`),
      open: (id) => void said.push(`open ${id}`),
      dismissFailure: () => set({ failure: null }),
    },
    catalog: {
      collection: (kind) => {
        said.push(`collection ${kind}`);
        return answer({ apps: APPS, page: 1, totalPages: 1, total: APPS.length });
      },
      category: (id) => answer({ apps: APPS.slice(0, 1), page: 1, totalPages: 1, total: 1 }).finally(() => said.push(`category ${id}`)),
      search: (query) => {
        said.push(`search ${query}`);
        return answer({ apps: query === "vlc" ? APPS.slice(0, 1) : [], page: 1, totalPages: 1, total: 1 });
      },
      details: (id) => answer(details(id, APPS.find((app) => app.id === id)?.name ?? id, far ? { license: "LicenseRef-proprietary" } : {})),
    },
    recommended: () => answer(APPS.slice(0, 2)),
    restart: () => void said.push("restart"),
    leave: () => void said.push("leave"),
  });
  const view = (): TvPackagesView => tv.getSnapshot();
  const press = async (...keys: TvKey[]): Promise<void> => {
    for (const key of keys) {
      tv.key(key);
      // The catalog's answers are promises: let them land.
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    }
  };
  const names = (): string[] => {
    const { scene } = view();
    if (scene.kind === "grid") return scene.tiles.map((tile) => tile.name);
    if (scene.kind === "typing") return [scene.typing.text];
    return (scene.kind === "app" ? scene.page.buttons : scene.buttons).map((button) => button.words);
  };
  const at = (): number => {
    const { scene } = view();
    return scene.kind === "typing" ? -1 : scene.at;
  };
  return { tv, said, set, view, press, names, at };
}
