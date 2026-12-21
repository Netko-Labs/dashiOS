/**
 * The System Settings window (docs/design.html, "Settings"): the sidebar of
 * panes on the left, the chosen pane on the right, in Control Center's
 * tokens. One chrome row: the compositor's window lights and the search
 * field sit on the sidebar's top row, and the pane's title is the content's
 * own top row; no toolbar, no second bar. Typing in the search lists the
 * panes and rows found in the sidebar's place (find.ts); ↑ ↓ choose, Return
 * opens the pane at the row and lights it, Esc clears; ❖F (Edit › Find)
 * comes back to it.
 */

import { controlMenuHighlight, INK_SLIDER, MenuHighlightContext, TooltipLayer, useControlColors } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { useMemo, useState, useSyncExternalStore } from "react";
import { waitingCount } from "../agents/presence.ts";
import { Group, Note } from "../shared/cards/index.ts";
import type { Nav, PaneId } from "../shared/settings/index.ts";
import { type AppMixer, useAppNames } from "../sound/index.ts";
import { LookPane } from "./appearance.tsx";
import type { PaneContext } from "./context.ts";
import { ControlCenterPane } from "./control-center.tsx";
import { useSettings } from "./hooks.ts";
import { KeyboardPane } from "./keyboard.tsx";
import { appRows, type FindFocus, type Found, findSettings, moveFound } from "./lib/find.ts";
import { AboutPane } from "./lib/panes/about.tsx";
import { AgentsPane } from "./lib/panes/agents.tsx";
import { BatteryPane } from "./lib/panes/battery.tsx";
import { BluetoothPane } from "./lib/panes/bluetooth.tsx";
import { DateTimePane } from "./lib/panes/date-time.tsx";
import { DesktopDockPane } from "./lib/panes/desktop-dock.tsx";
import { DisplaysPane } from "./lib/panes/displays.tsx";
import { ExtensionsPane } from "./lib/panes/extensions.tsx";
import { GraphicsPane } from "./lib/panes/graphics.tsx";
import { LanguageRegionPane } from "./lib/panes/language-region.tsx";
import { LockScreenPane } from "./lib/panes/lock-screen.tsx";
import { MousePane } from "./lib/panes/mouse.tsx";
import { NetworkPane } from "./lib/panes/network.tsx";
import { NotificationsPane } from "./lib/panes/notifications.tsx";
import { PasswordsPane } from "./lib/panes/passwords.tsx";
import { YourDashiPane } from "./lib/panes/persona.tsx";
import { PrivacyPane } from "./lib/panes/privacy.tsx";
import { RecentPane } from "./lib/panes/recent.tsx";
import { SoundPane } from "./lib/panes/sound.tsx";
import { TrackpadPane } from "./lib/panes/trackpad.tsx";
import { UsersPane } from "./lib/panes/users.tsx";
import { VoicePane } from "./lib/panes/voice.tsx";
import { WallpaperPane } from "./lib/panes/wallpaper.tsx";
import { PAGE } from "./lib/row.tsx";
import { PaneStoresContext } from "./lib/setting.tsx";
import { Sidebar } from "./lib/sidebar.tsx";
import { SIDEBAR } from "./lib/sidebar-measures.ts";
import { SpotContext, type SpotHost } from "./spot.tsx";
import { Page, SaveError } from "./ui.tsx";

/**
 * The widest row that can't fold: a knob, its words at their least
 * (`PAGE.words`) and a slider beside them (Mouse's and Trackpad's speeds,
 * Keyboard's repeat). Pills wrap and stacked controls sit under the words,
 * so every other row fits in it.
 */
const WIDEST_ROW = 8 + PAGE.knob + 12 + PAGE.words + 12 + INK_SLIDER.width + 16;

/**
 * The window's size: the design's height (640), and wide enough for its
 * rows (a knob, the words, and four pills of the power mode) beside the
 * 232 sidebar. The sidebar scrolls in it, with the chosen pane kept in view.
 *
 * Its least size is where the sidebar and every pane still work: across,
 * the sidebar, the page's margins and the widest row (744); down, the title row,
 * the tallest hero (Displays', 207) and the page's bottom margin (285),
 * rounded up to 300. A page taller than the window scrolls.
 */
export const SETTINGS_WINDOW = {
  width: 920,
  height: 640,
  minWidth: SIDEBAR.width + 2 * PAGE.sides + WIDEST_ROW,
  minHeight: 300,
} as const;

/** A pane whose part of the shell did not start in this session. */
function NoService({ title, testID, note }: { title: string; testID: string; note: string }) {
  return (
    <Page title={title}>
      <Group testID={testID}>
        <Note>{note}</Note>
      </Group>
    </Page>
  );
}
const AGAIN = "Log out and in again to start it.";

function Displays({ ctx }: { ctx: PaneContext }) {
  const { screens, settings, services } = ctx;
  const { laptop, refresh, devices, screens: lights } = services;
  return <DisplaysPane screens={screens} settings={settings} laptop={laptop} refresh={refresh} devices={devices} lights={lights ?? null} />;
}

function Keyboard({ ctx }: { ctx: PaneContext }) {
  return (
    <KeyboardPane
      settings={ctx.settings}
      layouts={ctx.layouts}
      laptop={ctx.services.laptop}
      clipboard={ctx.clipboard ?? null}
      {...(ctx.installedApp ? { installed: ctx.installedApp } : {})}
    />
  );
}

function Privacy({ ctx }: { ctx: PaneContext }) {
  return (
    <PrivacyPane
      grants={ctx.grants}
      home={ctx.home}
      settings={ctx.settings}
      show={ctx.show}
      {...(ctx.privacy ? { privacy: ctx.privacy } : {})}
      {...(ctx.installedApp ? { installedApp: ctx.installedApp } : {})}
    />
  );
}

function Pane({ id, ctx }: { id: PaneId; ctx: PaneContext }) {
  switch (id) {
    case "appearance":
    case "accessibility":
      return <LookPane id={id} flags={ctx.flags} settings={ctx.settings} />;
    case "wallpaper":
      return <WallpaperPane settings={ctx.settings} chooser={ctx.chooser} showInFiles={ctx.showInFiles} />;
    case "displays":
      return <Displays ctx={ctx} />;
    case "control-center":
      return <ControlCenterPane editor={ctx.controlCenter?.() ?? null} show={ctx.show} />;
    case "extensions":
      return <ExtensionsPane source={ctx.extensions ?? null} controls={ctx.controlCenter?.() ?? null} />;
    case "desktop-dock":
      return <DesktopDockPane screens={ctx.screens} />;
    case "keyboard":
      return <Keyboard ctx={ctx} />;
    case "trackpad":
      return <TrackpadPane settings={ctx.settings} pointers={ctx.pointers ?? null} />;
    case "mouse":
      return <MousePane settings={ctx.settings} />;
    case "date-time":
      return <DateTimePane region={ctx.region} settings={ctx.settings} />;
    case "language-region":
      return <LanguageRegionPane region={ctx.region} settings={ctx.settings} />;
    case "lock-screen":
      return <LockScreenPane settings={ctx.settings} lock={ctx.lock} show={ctx.show} />;
    case "notifications":
      return <NotificationsPane settings={ctx.settings} notifications={ctx.notifications} installedApp={ctx.installedApp} />;
    case "passwords":
      return ctx.passwords ? (
        <PasswordsPane passwords={ctx.passwords} />
      ) : (
        <NoService
          title="Passwords"
          testID="passwords-none"
          note={`Dashi's vault isn't running in this session, so there are no passwords to show. ${AGAIN}`}
        />
      );
    case "agents":
      return <AgentsPane ctx={ctx} />;
    case "persona":
      return <YourDashiPane ctx={ctx} />;
    case "voice":
      return ctx.voice ? (
        <VoicePane
          settings={ctx.settings}
          voice={ctx.voice}
          {...(ctx.dictation ? { dictation: ctx.dictation } : {})}
          {...(ctx.byPerson ? { byPerson: ctx.byPerson } : {})}
        />
      ) : (
        <NoService title="Voice" testID="voice-none" note={`Voice isn't running in this session. ${AGAIN}`} />
      );
    case "privacy":
      return <Privacy ctx={ctx} />;
    case "about":
      return <AboutPane about={ctx.about} openSetup={ctx.openSetup} />;
    case "network":
      return <NetworkPane services={ctx.services} />;
    case "bluetooth":
      return <BluetoothPane services={ctx.services} />;
    case "sound":
      return <SoundPane services={ctx.services} />;
    case "battery":
      return <BatteryPane services={ctx.services} settings={ctx.settings} show={ctx.show} />;
    case "graphics":
      return <GraphicsPane laptop={ctx.services.laptop} />;
    case "users":
      return <UsersPane services={ctx.services} chooser={ctx.chooser} />;
    case "recent":
      return <RecentPane changes={ctx.settings.changes} settings={ctx.settings} flags={ctx.flags} show={ctx.show} />;
  }
}

const NO_GRAPHICS = { subscribe: () => () => {}, getSnapshot: () => false };

/** The panes listed only when the machine has them: Graphics with a graphics card. */
function useOptionalPanes(ctx: PaneContext): ReadonlySet<PaneId> {
  const graphics = ctx.services.laptop?.graphics;
  const source = graphics ? { subscribe: graphics.subscribe, getSnapshot: () => graphics.getSnapshot().hasCard } : NO_GRAPHICS;
  const hasCard = useSyncExternalStore(source.subscribe, source.getSnapshot);
  return hasCard ? GRAPHICS_PANES : NONE;
}
const GRAPHICS_PANES: ReadonlySet<PaneId> = new Set(["graphics"]);
const NONE: ReadonlySet<PaneId> = new Set();
const NO_FIND = { subscribe: () => () => {}, getSnapshot: () => 0 };
const NO_AGENT_LIST: readonly { status: string }[] = [];
const NO_AGENTS = { subscribe: () => () => {}, getSnapshot: () => NO_AGENT_LIST };

/** The sidebar's search: what was typed, what it found, and which result ↑ and ↓ are on. */
function useSearch(shown: ReadonlySet<PaneId>, open: (found: Found) => void, mixer: AppMixer | undefined) {
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState(0);
  // The apps playing sound are found by name, at their rows in Sound's Apps card.
  const apps = useAppNames(mixer);
  const found = useMemo(() => findSettings(query, (pane) => !pane.optional || shown.has(pane.id), appRows(apps)), [query, shown, apps]);
  const at = Math.min(chosen, found.length - 1);
  return {
    query,
    found,
    chosen: at,
    onQuery: (next: string) => {
      setQuery(next);
      setChosen(0);
    },
    onKey: (key: "Escape" | "ArrowUp" | "ArrowDown") => {
      if (key === "Escape") setQuery("");
      else setChosen(moveFound(at, key === "ArrowUp" ? -1 : 1, found.length));
    },
    onSubmit: () => {
      const pick = found[at];
      if (pick) open(pick);
    },
    choose: (index: number) => {
      setChosen(index);
      const pick = found[index];
      if (pick) open(pick);
    },
  };
}

export function SettingsWindow({ ctx, nav, spots, find }: { ctx: PaneContext; nav: Nav; spots?: SpotHost; find?: FindFocus }) {
  const colors = useControlColors();
  const current = useSyncExternalStore(nav.subscribe, nav.getSnapshot);
  const { error } = useSettings(ctx.settings);
  const shown = useOptionalPanes(ctx);
  const focusSerial = useSyncExternalStore(find?.subscribe ?? NO_FIND.subscribe, find?.getSnapshot ?? NO_FIND.getSnapshot);
  const agents = useSyncExternalStore(ctx.agents?.subscribe ?? NO_AGENTS.subscribe, ctx.agents?.getSnapshot ?? NO_AGENTS.getSnapshot);
  // A result opens its pane at its row, lit (spot.tsx).
  const search = useSearch(
    shown,
    (found) => {
      nav.select(found.pane);
      if (found.row) spots?.focus.request(found.pane, found.row);
    },
    ctx.services.mixer,
  );
  // The registry's rows read and write these (setting.tsx).
  const stores = useMemo(() => ({ settings: ctx.settings, flags: ctx.flags }), [ctx.settings, ctx.flags]);
  const results = search.query.trim() === "" ? null : { query: search.query, found: search.found, chosen: search.chosen, onChoose: search.choose };
  const highlight = useMemo(() => controlMenuHighlight(colors), [colors]);
  return (
    <PaneStoresContext.Provider value={stores}>
      <MenuHighlightContext.Provider value={highlight}>
        <SpotContext.Provider value={spots ?? null}>
          <SaveError.Provider value={error !== null}>
            {/* The focus ring is Control Center's lavender in every control inside. Esc that no control took clears the search. */}
            <View
              testID="settings-window"
              onWindowKeyDown={(event) => {
                if (event.key === "escape" && search.query !== "") search.onQuery("");
              }}
              style={{ flex: 1, flexDirection: "row", position: "relative", focusRingColor: colors.focus }}
            >
              {/* The window's top layer (as AppWindow's): a row's "More" menu draws there, over the cards (@dashios/ui folded.tsx). */}
              <TooltipLayer>
                <Sidebar
                  current={current}
                  onSelect={(pane) => nav.select(pane)}
                  shown={shown}
                  search={{ ...search, focusSerial }}
                  waiting={waitingCount(agents)}
                  {...(results ? { results } : {})}
                />
                {/* The sidebar is glass, the pane opaque (GL-6): the window paints no ground under the sidebar. */}
                <View style={{ flex: 1, flexDirection: "column", minWidth: 0, backgroundColor: colors.window }}>
                  {/* A pane's state is its own: switching panes starts the next one fresh. */}
                  <Pane key={current} id={current} ctx={ctx} />
                </View>
              </TooltipLayer>
            </View>
          </SaveError.Provider>
        </SpotContext.Provider>
      </MenuHighlightContext.Provider>
    </PaneStoresContext.Provider>
  );
}
