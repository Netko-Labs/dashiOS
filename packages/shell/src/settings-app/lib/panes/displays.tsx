/**
 * Displays (docs/design.html, "Settings"): its hero is the display at its
 * real shape with its facts, and the title names it ("Displays ·
 * Built-in"). With several, each is in the hero and a press chooses which
 * the cards change; Arrange turns the hero into the arrangement to drag
 * (edges snap). Then the common choices: the screen's brightness (Control
 * Center's slider: the built-in screen's backlight, a monitor's over
 * DDC/CI), the refresh rate (Automatic first where the
 * built-in screen offers it: its top rate plugged in, about 60 Hz on
 * battery, display-config/auto-refresh.ts), the scale (the nearest four,
 * "More" for the rest), and Night Shift. Resolution, rotation and the
 * rest sit under it (display-cards.tsx), so the pane stays short. A scale
 * applies at once and is remembered for the next session; resolution,
 * rotation, and turning a screen off are tried first and asked about
 * ("Keep these settings?", display-config/), so a mode a monitor cannot
 * show comes back by itself.
 */

import { SPACE } from "@dashi/ui";
import { View } from "@mirinjs/metal";
import { useCallback, useState, useSyncExternalStore } from "react";
import { DeviceStore, useDevices } from "../../../control-center/devices.ts";
import type { AutoRefresh, RefreshScreen } from "../../../display-config/auto-refresh.ts";
import { mirrorSource } from "../../../display-config/mirror.ts";
import { type Mode, type Monitor, rateOf, ratesOf, sizeLabel } from "../../../display-config/monitors.ts";
import { SOFTWARE_BRIGHTNESS } from "../../../display-config/software-brightness.ts";
import type { ScreenInfo } from "../../../displays.ts";
import type { Laptop } from "../../../laptop/start.ts";
import { Button, Caption, Group } from "../../../shared/cards/index.ts";
import { SUN } from "../../../shared/settings/index.ts";
import type { MonitorLights } from "../../../system/monitor-lights.ts";
import { DEFAULT_WALLPAPER_MODE, wallpaperStill } from "../../../wallpaper/catalog.ts";
import { useScreens, useSettings } from "../../hooks.ts";
import type { SettingsStore } from "../../store.ts";
import { Choices, Hero, Page, Slider, Switch } from "../../ui.tsx";
import { chosenMonitor, displayHero, displayName, scaleOffer } from "../heroes.ts";
import { isCurrentScale, logicalSize, type ScreensStore, scaleChoices, scaleLabel } from "../screens.ts";
import { Setting } from "../setting.tsx";
import { ArrangementView } from "./arrangement.tsx";
import { OffScreenCard, ScreenDetails, X11AppsSection } from "./display-cards.tsx";
import { DisplayHero } from "./display-hero.tsx";
import { PanelOverdriveSection } from "./laptop-parts.tsx";
import { NightShiftSection } from "./night-shift.tsx";
import { Failure } from "./parts.tsx";

/** What Automatic refresh rate says of this screen; null without it (no built-in screen, a test). */
function useRefreshScreen(refresh: AutoRefresh | null, name: string): RefreshScreen | null {
  const subscribe = useCallback((listener: () => void) => refresh?.subscribe(listener) ?? (() => {}), [refresh]);
  return useSyncExternalStore(subscribe, () => refresh?.getSnapshot().screens.find((screen) => screen.name === name) ?? null);
}

const AUTOMATIC = "automatic";

/** No device store (a test): a store nobody refreshed, which reads nothing, so no backlight. */
const NO_DEVICES = new DeviceStore();

/** A rate as its pill says it: "120", "59.95". */
const hertz = (refreshMhz: number): string => {
  const value = Math.round(refreshMhz / 10) / 100;
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
};

/** The refresh rate row: Automatic first where the screen offers it, then the rates at its size, fastest first. */
function RefreshRate({ monitor, store, refresh }: { monitor: Monitor & { mode: Mode }; store: ScreensStore; refresh: AutoRefresh | null }) {
  const auto = useRefreshScreen(refresh, monitor.name);
  const mode = monitor.mode;
  const rates = ratesOf(monitor.modes, mode);
  if (rates.length <= 1) return null;
  const offered = auto?.decision.offered === true;
  const automatic = offered && auto?.choice === "automatic";
  const current = rateOf(rates, mode.refreshMhz) ?? mode.refreshMhz;
  return (
    <Setting id="displays/refresh-rate" stack={false} detail={automatic && auto ? `Automatic: ${auto.decision.why}` : `${hertz(current)} Hz`}>
      <Choices<number | string>
        testID={`display-refresh:${monitor.name}`}
        options={[...(offered ? [{ value: AUTOMATIC, label: "Auto" }] : []), ...rates.map((rate) => ({ value: rate, label: hertz(rate) }))]}
        value={automatic ? AUTOMATIC : current}
        onChange={(rate) => void store.setRate(monitor.name, typeof rate === "number" ? rate : AUTOMATIC)}
      />
    </Setting>
  );
}

/** The scale: the one in use and its neighbours as pills, "More" for the rest; the row says what the screen looks like. */
function Scale({ monitor, screen, store }: { monitor: Monitor; screen: ScreenInfo; store: ScreensStore }) {
  const choices = scaleChoices(screen);
  const current = choices.find((choice) => isCurrentScale(screen, choice)) ?? screen.scale;
  return (
    <Setting id="displays/scale" stack={false} detail={`Looks like ${sizeLabel(logicalSize(screen, screen.scale))}`}>
      <Choices
        testID={`display-scale:${monitor.name}`}
        options={choices.map((scale) => ({ value: scale, label: scaleLabel(scale) }))}
        common={scaleOffer(choices, current, 4).shown}
        value={current}
        onChange={(scale) => void store.setScale(monitor.name, scale)}
      />
    </Setting>
  );
}

/** The screen's brightness, as Control Center's slider sets it (the pane leaves it out for a screen Dashi can't dim). */
function Brightness({ level, onChange }: { level: number; onChange: (level: number) => void }) {
  return (
    <Setting id="displays/brightness">
      <Slider testID="display-brightness" outlined value={level} glyph={SUN} format={(value) => `${Math.round(value * 100)}%`} onChange={onChange} />
    </Setting>
  );
}

const EMPTY_LIGHTS = [] as const;
const NO_LIGHTS = { subscribe: () => () => {}, getSnapshot: () => EMPTY_LIGHTS } as const;

/** The chosen screen's brightness row: the built-in backlight, or a monitor Dashi dims over DDC/CI; null for one it can't. */
function useBrightnessRow(monitor: Monitor | null | undefined, devices: DeviceStore | null | undefined, lights: MonitorLights | null | undefined) {
  const { brightness } = useDevices(devices ?? NO_DEVICES);
  const source = lights ?? NO_LIGHTS;
  const light = useSyncExternalStore(source.subscribe, source.getSnapshot).find((each) => each.connector === monitor?.name);
  if (light && lights) return { level: light.level, onChange: (level: number) => lights.setLevel(light.connector, level) };
  if (monitor?.builtIn && devices && brightness !== null) return { level: brightness, onChange: (level: number) => devices.setBrightnessLevel(level) };
  return null;
}

/** Night Shift's switch, the same as Control Center's tile; its schedule is said once, on Night Shift's card (SE-7). */
function NightShiftRow() {
  return <Setting id="displays/night-shift" control="night-switch" />;
}

function SoftwareBrightness({ name, settings }: { name: string; settings: SettingsStore }) {
  const level = useSettings(settings).data.displays[name]?.softwareBrightness ?? SOFTWARE_BRIGHTNESS.max;
  const [reset, setReset] = useState(0);
  const restore = () => {
    // Discard a pending keyboard adjustment as well as the saved value.
    setReset((version) => version + 1);
    settings.setSoftwareBrightness(name, SOFTWARE_BRIGHTNESS.max);
  };
  return (
    <Setting id="displays/software-brightness">
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.m, flexWrap: "wrap" }}>
        <Slider
          key={`${name}:${reset}`}
          testID={`software-brightness:${name}`}
          outlined
          value={level}
          range={SOFTWARE_BRIGHTNESS}
          glyph={SUN}
          format={(value) => `${value}%`}
          onCommit={(value) => settings.setSoftwareBrightness(name, value)}
        />
        <Button label="Reset" testID={`software-brightness-reset:${name}`} disabled={level === SOFTWARE_BRIGHTNESS.max} onPress={restore} />
      </View>
    </Setting>
  );
}

/** Mirroring: the other displays show the built-in one (the main one without it), as Control Center's tile does. */
function MirrorRow({ monitors, store }: { monitors: readonly Monitor[]; store: ScreensStore }) {
  const mirrored = monitors.find((monitor) => monitor.mirrorOf !== undefined);
  const sourceName = mirrored?.mirrorOf ?? mirrorSource(monitors);
  const source = monitors.find((monitor) => monitor.name === sourceName);
  if (!source) return null;
  const label = displayName(source, monitors);
  return (
    <Setting id="displays/mirror" detail={mirrored ? `The others show ${label}` : `The others would show ${label}`}>
      <Switch testID="displays-mirror-switch" on={mirrored !== undefined} onChange={(on) => void store.setMirroring(on)} />
    </Setting>
  );
}

/** The picture the hero's screens show: the wallpaper in use (a video's still picture under it). */
function useWallpaperPicture(settings: SettingsStore): string {
  const { wallpaper } = useSettings(settings).data;
  const still = { path: wallpaper.path, mode: wallpaper.mode ?? DEFAULT_WALLPAPER_MODE };
  return wallpaperStill(still) ?? "";
}

export function DisplaysPane({
  screens,
  settings,
  laptop,
  refresh,
  devices,
  lights,
}: {
  screens: ScreensStore;
  settings: SettingsStore;
  laptop?: Laptop | null;
  refresh?: AutoRefresh | null;
  devices?: DeviceStore | null;
  lights?: MonitorLights | null;
}) {
  const state = useScreens(screens);
  const wallpaper = useWallpaperPicture(settings);
  const [asked, setAsked] = useState<string | null>(null);
  const [arranging, setArranging] = useState(false);
  const on = state.monitors.filter((monitor) => monitor.enabled);
  const off = state.monitors.filter((monitor) => !monitor.enabled);
  const monitor = chosenMonitor(state.monitors, asked);
  const screen = monitor ? state.screens.find((each) => each.name === monitor.name) : undefined;
  const several = on.length > 1;
  const name = monitor ? displayHero(monitor, { width: 1, height: 1 }, { all: state.monitors }).name : undefined;
  // A row that has nothing to show is left out here, so the card draws no hairline for it.
  const brightness = useBrightnessRow(monitor, devices, lights);
  const rates = monitor?.mode ? ratesOf(monitor.modes, monitor.mode).length : 0;
  return (
    <Page title="Displays" {...(name ? { detail: name } : {})}>
      {state.loaded && state.screens.length === 0 && state.monitors.length === 0 && (
        <Failure testID="displays-none">Dashi can't see a display right now. Log out and in again.</Failure>
      )}
      {monitor && (
        <Hero testID="displays-hero-card">
          {arranging && several ? (
            <View style={{ flex: 1, alignItems: "center" }}>
              <ArrangementView monitors={state.monitors} onMove={(moved, spot) => void screens.arrange({ [moved]: spot })} />
            </View>
          ) : (
            <DisplayHero monitors={state.monitors} chosen={monitor.name} rateRow={rates > 1} wallpaper={wallpaper} onChoose={setAsked} />
          )}
        </Hero>
      )}
      {monitor?.mode && (
        <Group testID={`display:${monitor.name}`}>
          {brightness && <Brightness level={brightness.level} onChange={brightness.onChange} />}
          {monitor.builtIn && monitor.gammaSupported && <SoftwareBrightness name={monitor.name} settings={settings} />}
          {rates > 1 && <RefreshRate monitor={{ ...monitor, mode: monitor.mode }} store={screens} refresh={refresh ?? null} />}
          {screen && <Scale monitor={monitor} screen={screen} store={screens} />}
          <NightShiftRow />
        </Group>
      )}
      {monitor && several && (
        <Group testID="displays-arrange">
          <Setting id="displays/arrange" detail={`${on.length} displays connected`}>
            {/* Done is ink while arranging (SE-2). */}
            <Button testID="displays-arrange-button" label={arranging ? "Done" : "Arrange"} primary={arranging} onPress={() => setArranging((now) => !now)} />
          </Setting>
          <MirrorRow monitors={state.monitors} store={screens} />
        </Group>
      )}
      {monitor?.mode && <ScreenDetails monitor={monitor} store={screens} canTurnOff={several} />}
      {off.map((each) => (
        <OffScreenCard key={each.name} monitor={each} store={screens} />
      ))}
      {state.error !== null && <Failure testID="displays-error">The displays didn't answer, so nothing changed. Try again in a moment.</Failure>}
      <Caption>
        Windows move with the screen when its scale changes. The choice is kept for the next login. A new resolution or rotation goes back by itself unless you
        keep it.
      </Caption>
      <PanelOverdriveSection laptop={laptop ?? null} />
      <X11AppsSection />
      <NightShiftSection settings={settings} />
    </Page>
  );
}
