/**
 * The bars (main.tsx): a menu bar on every screen and the Dock on the primary
 * one, following the screens as they come and go; the bar's tooltips, what
 * keeps the bar's menus up, and what Restart and Shut Down say while they wait.
 */

import { placedScreens } from "../active-screen.ts";
import { joinShellMenus } from "../applets/index.ts";
import { appFor } from "../apps.ts";
import type { Compositor } from "../compositor/index.ts";
import { AnimationTargets, type DockRuntime, dockScreen, startDock, startDockExtras, TileStore } from "../dock/index.ts";
import type { KeepAwakeSource } from "../keepawake/index.ts";
import { screenAt } from "../layout.ts";
import { type BarPill, barHold, MenuBar, MenuBars, startBarTips } from "../menubar/index.ts";
import type { Menus } from "../menus/index.ts";
import type { NotifyInput } from "../notifications/index.ts";
import { openOverlay } from "../overlay.tsx";
import { CORNER_RADIUS, DEFAULT_CORNERS } from "../shared/appearance/index.ts";
import type { App } from "../shared/apps/index.ts";
import { configureMachineEnd } from "../shutdown.ts";
import { SOFTWARE_ID } from "../software/index.ts";
import type { VoiceParts } from "../voice/index.ts";
import { startXwaylandScaling } from "../xwayland-scale.ts";
import type { AgentBasics, Handoff } from "./agents.ts";
import type { Catalog, KeepingAwake, Programs } from "./apps.ts";
import type { Arranging } from "./desktop.ts";
import { BarRows } from "./lib/bar-rows.ts";
import { BAR_NAMESPACE, barPill, barSources, chipSource } from "./lib/bar-sources.ts";
import { taskbarPictureHost } from "./lib/taskbar-pictures.ts";
import type { Look } from "./look.ts";
import type { BarMenus } from "./menus.tsx";
import type { Notices } from "./notices.ts";
import type { Screenshots } from "./overlays.tsx";
import type { LateParts } from "./parts.ts";
import type { Late, Services } from "./services.ts";
import type { Screens, Stores } from "./session.ts";
import type { Guards, SystemStores } from "./system.ts";

/** What Restart or Shut Down says when apps aren't closing: who, and how long until the machine goes without them. */
export function machineEndNotice(names: readonly string[], seconds: number, what: "restart" | "shutdown"): NotifyInput {
  return {
    appName: "Dashi",
    appIcon: "",
    summary: what === "restart" ? "Restarting" : "Shutting Down",
    body: `${names.join(", ")} ${names.length === 1 ? "isn’t" : "aren’t"} closing. Dashi will ${what === "restart" ? "restart" : "shut down"} without ${names.length === 1 ? "it" : "them"} in ${seconds} s.`,
    actions: [],
    urgency: "critical",
    expireTimeout: 0,
    imagePath: "",
    desktopEntry: "",
    category: "system",
    transient: true,
    resident: false,
  };
}

interface HoldNeeds {
  compositor: Compositor | null;
  apps: App[];
  catalog: Catalog;
  notices: Notices;
  arranging: Arranging;
  programs: Programs;
  menus: Menus;
  services: Services;
}

/** The bar's tooltips, how the machine ends, and what keeps the bar and its menus up. */
export function startBarHolds({ compositor, apps, catalog, notices, arranging, programs, menus, services }: HoldNeeds): ReturnType<typeof startBarTips> {
  /** The bar's tooltip (the agent mark's words), a small surface under it. */
  const barTips = startBarTips(openOverlay);

  // Restart and Shut Down give the apps 10 s, then go regardless of what is stuck (shutdown.ts).
  configureMachineEnd({
    processes: async () => {
      const windows = compositor ? await compositor.windows() : [];
      const byPid = new Map(
        windows.flatMap((window) =>
          window.pid === null || window.pid === process.pid ? [] : [[window.pid, appFor(apps, window, catalog.installedApp).name] as const],
        ),
      );
      return [...byPid].map(([pid, name]) => ({ pid, name }));
    },
    waiting: (names, seconds, what) => notices.notifications.store.notify(machineEndNotice(names, seconds, what)),
  });
  // A menu open on the revealed bar keeps it there (fullscreen.ts), and keeps the app's menus in the bar;
  // so does the keyboard in the bar (⌃F2, menus/bar-keys.ts), with nothing open yet.
  // So does a shell sheet that took the keyboard for the app in front (bar-hold.ts): the bar keeps its menus.
  const menusUp = (): boolean => {
    const { popover, bar } = menus.controller.getSnapshot();
    return popover !== null || bar !== undefined;
  };
  const holdAppMenus = (): void => programs.appMenus.hold(menusUp() || barHold.getSnapshot());
  const stopHoldingForPopovers = menus.controller.subscribe(() => {
    arranging.fullscreenBars?.hold(menusUp());
    holdAppMenus();
  });
  // A shell menu or panel opening closes an applet's popover, and the other way round (applets/popovers.ts).
  const stopJoiningPopovers = joinShellMenus(programs.appletPopovers, menus.controller);
  const stopHoldingForSheets = barHold.subscribe(holdAppMenus);
  services.add("bar holds", () => {
    stopHoldingForPopovers();
    stopHoldingForSheets();
    stopJoiningPopovers();
  });
  return barTips;
}

export interface BarsNeeds {
  compositor: Compositor | null;
  apps: App[];
  screens: Screens;
  firstScreens: string[];
  primaryScreen: string | undefined;
  stores: Stores;
  look: Look;
  catalog: Catalog;
  awake: KeepingAwake;
  /** Keep Awake: its bean in every bar (keepawake/). */
  keepAwake: KeepAwakeSource;
  programs: Programs;
  menus: Menus;
  mixer: BarMenus["mixer"];
  system: SystemStores;
  guards: Guards;
  agents: AgentBasics;
  handoff: Handoff;
  screenshots: Screenshots;
  barTips: ReturnType<typeof startBarTips>;
  /** Talking to Dashi: the chip in every bar (voice/). */
  talking: VoiceParts;
  services: Services;
  late: Late<LateParts>;
}

/**
 * The Dock sits on the primary screen (dock/start.tsx: the Dock or the taskbar). Unplug that screen
 * and the Dock is opened again on the one that takes over (the menu bars decide which); a Dock
 * surface dying with its screen still there ends the shell.
 */
export function startBars(needs: BarsNeeds): MenuBars {
  const { compositor, screens, stores, catalog, services, late } = needs;
  // Nothing of Dashi's agent in the bar at rest (decisions.md D261): its persona for the one indicator, and which of its turns are watched elsewhere.
  const pill: BarPill = barPill(late);
  const dockTiles = new TileStore();
  const dockRuntime = openDock(needs, dockTiles, (output) => void primaryHostLost(output));
  dockRuntime.place(needs.primaryScreen);
  // Windows minimize toward their Dock tiles: the compositor draws it, the Dock knows where the tiles are (dock/animation-targets.ts).
  const animationTargets = compositor
    ? new AnimationTargets({
        compositor,
        catalog: catalog.catalog,
        tiles: dockTiles,
        placement: async () => {
          const screen = dockScreen(await compositor.outputs(), dockRuntime.screen ?? menuBars.primaryName ?? needs.primaryScreen);
          return screen ? { screen, style: stores.dockPrefs.snapshot.style } : null;
        },
      })
    : null;
  // A new window rises out of its app's tile (M2): the arranger asks as it places it.
  late.set("dockTileFor", (window) => animationTargets?.tileFor(window) ?? null);
  const stopAnimationTargets = animationTargets?.start() ?? (() => {});
  services.add("dock animation targets", stopAnimationTargets);

  // The Dock's host died: if its screen is still there the shell ends (the
  // session restarts it); if the screen just left, everything moves to another.
  async function primaryHostLost(output: string | undefined): Promise<void> {
    const names = await screens.names();
    if (output === undefined || names === null || names.includes(output)) return late.get("quit")();
    followScreens(names);
  }

  /** The screens changed: bars on each, and the primary (with the Dock) on one that is left. */
  function followScreens(names: string[]): void {
    menuBars.sync(names, screens.mainDisplay);
    const primary = menuBars.primaryName;
    if (primary !== null) dockRuntime.place(primary, names);
  }

  // The bars' row follows the text size at once (D1252): each bar is told its new height and zone.
  const rows = new BarRows({ textSize: needs.look.textSize.textSize, outputs: async () => (compositor ? compositor.outputs() : []) });
  const stopRows = needs.look.textSize.subscribe(() => void rows.follow());
  services.add("bar rows", stopRows);
  // One bar per screen, all of the same MenuBar. The primary's host dying with
  // its screen still there ends the shell (below); a bar of a screen that was
  // unplugged just goes, and if it was the primary the primary moves.
  const menuBars = late.set(
    "menuBars",
    new MenuBars({
      open: (output, onClosed, primary) => openMenuBar(needs, { pill, rows }, output, onClosed, primary),
      onPrimaryLost: () => late.get("quit")(),
      onPrimaryChanged: (name) => dockRuntime.place(name),
      screens: () => screens.names(),
    }),
  );
  services.add("menu bars", () => menuBars.close());
  menuBars.start(needs.firstScreens, screens.mainDisplay);
  const stopFollowingScreens = compositor
    ? compositor.on((event) => {
        if (event.event === "outputs-changed") void screens.names().then((names) => names && followScreens(names));
      })
    : () => {};
  services.add("screens", stopFollowingScreens);
  // X11 apps drawn at the screens' scale, not stretched (xwayland-scale.ts).
  const { state } = needs.look;
  state.xwaylandScaling = compositor ? startXwaylandScaling({ compositor, choice: () => state.xwaylandChoice }) : null;
  services.add("xwayland-scale", () => state.xwaylandScaling?.stop());
  return menuBars;
}

/** The Dock, with apps' counts and downloads and the Trash, which asks the person before it empties (DK-3, DK-4). */
function openDock(needs: BarsNeeds, dockTiles: TileStore, onLost: (output: string | undefined) => void): DockRuntime {
  const { compositor, stores, catalog, services } = needs;
  const extras = startDockExtras((question) => needs.agents.agentUi.confirmPerson(question), stores.settingsStore);
  catalog.dock.trash = extras.trash;
  services.add("dock badges and trash", () => extras.close());
  // The Store's key says how many updates wait (DK-3): the shell's own word for it, which the Store's own would cover.
  const waiting = needs.late.peek("updatesWaiting");
  if (waiting) {
    const tell = (): void => extras.badges.own(SOFTWARE_ID, { count: waiting.getSnapshot() });
    tell();
    services.add("store badge", waiting.subscribe(tell));
  }
  const dockRuntime = startDock({
    badges: extras.badges,
    trash: extras.trash,
    tiles: dockTiles,
    prefs: stores.dockPrefs,
    apps: needs.apps,
    catalog: catalog.catalog,
    pins: catalog.pins,
    toplevels: stores.toplevels,
    controller: catalog.dock,
    menus: needs.menus.controller,
    attention: needs.awake.attention,
    compositor,
    onLost,
    reduceMotion: () => needs.look.state.reduceMotion,
    // The taskbar's hover pictures and peek (AN-5): the outlines a peek draws wear the windows' own corners.
    pictures: compositor
      ? taskbarPictureHost({
          compositor,
          catalog: catalog.catalog,
          radius: () => CORNER_RADIUS[stores.settingsStore.getSnapshot().data.appearance.cornerRadius ?? DEFAULT_CORNERS],
        })
      : null,
    // The taskbar's Start and search open the launcher (AN-5), as the capsule's does.
    openLauncher: () => {
      if (!needs.late.peek("overlays")?.has("launcher")) needs.late.peek("launcher")?.open();
    },
    // The Dock follows the person to the screen whose bottom edge the pointer rests on (D555).
    ...(compositor ? { pointerScreen: () => pointerScreen(compositor) } : {}),
  });
  services.add("dock", () => dockRuntime.close());
  return dockRuntime;
}

/** The screen under the pointer now, if the compositor says. */
async function pointerScreen(compositor: Pick<Compositor, "outputs" | "session">): Promise<string | undefined> {
  const [outputs, session] = await Promise.all([compositor.outputs().catch(() => []), compositor.session().catch(() => null)]);
  return session?.pointer ? (screenAt(session.pointer, placedScreens(outputs)) ?? undefined) : undefined;
}

/** One screen's menu bar; the primary's host also reports the windows. */
function openMenuBar(needs: BarsNeeds, bar: { pill: BarPill; rows: BarRows }, output: string | undefined, onClosed: () => void, primary: boolean) {
  const { stores, programs, late } = needs;
  const { pill, rows } = bar;
  // The one chrome row grows with the text size it holds (D1165, VS-1), and follows it while open (D1252).
  const height = rows.height();
  return openOverlay(
    {
      title: "Menu bar",
      width: 1,
      height,
      // The anchor bar is the one surface that is always up, so its host reports the windows.
      ...(primary ? { capabilities: ["shell.toplevels"] } : {}),
      surface: {
        layer: "top",
        anchor: ["top", "left", "right"],
        exclusiveZone: height,
        namespace: BAR_NAMESPACE,
        ...(output === undefined ? {} : { output }),
      },
    },
    <MenuBar
      {...barSources(needs, output, pill)}
      apps={needs.apps}
      toplevels={stores.toplevels}
      appMenus={programs.appMenus.store}
      installed={needs.catalog.installedApp}
      voice={chipSource(needs.talking, late.get("pill"))}
    />,
    onClosed,
    (host) => {
      rows.note(host, output);
      if (primary) stores.toplevels.attach(host);
    },
  );
}
