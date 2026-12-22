/**
 * Applets in the shell: everyone's socket (`dashi-applets.sock`), the
 * installed applets in their sandboxes (launcher.ts), the layer-shell grants
 * for popovers (grants.ts), the sheet that catches a click outside an open
 * popover, the consent sheet, and the power mode for applets that ask
 * for it (power.ts). main.tsx starts this once.
 */

import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { appletDataRoot, appletsRoot, appletsSocketPath, type InstalledApplet, type Placement } from "@dashios/sdk";
import { CLEAR, Frosted, SHADOW } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import shell from "../../package.json" with { type: "json" };
import { addOnsFor, watchKillSwitch, watchQuietUpdates } from "../applet-store/index.ts";
import type { Compositor } from "../compositor/index.ts";
import { screensOf } from "../displays.ts";
import type { ExtrasStore } from "../extras/index.ts";
import type { OpenOverlay } from "../overlay.tsx";
import { APPLET_CONSENT, AppletConsentCard } from "../shared/applet-store/index.ts";
import { METAL_HOST } from "../shared/apps/index.ts";
import { barHeightNow } from "../theme.ts";
import type { AppletCommands } from "./commands.ts";
import type { AppletControls } from "./controls.ts";
import { installAllFirstParty } from "./first-party.ts";
import { AppletLauncher } from "./launcher.ts";
import type { AppletContext } from "./lib/connection-context.ts";
import { AppletGrants } from "./lib/grants.ts";
import { POPOVER_FRAME, type PopoverScreen, popoverFrame } from "./lib/placement.ts";
import { AppletScreens } from "./lib/screens.ts";
import { serveApplets } from "./lib/server.ts";
import type { AppletPopovers } from "./popovers.ts";
import type { AppletPower } from "./power.ts";
import type { ExtensionViews } from "./views.ts";

export interface StartAppletsOptions {
  compositor: Compositor | null;
  extras: ExtrasStore;
  openOverlay: OpenOverlay;
  /** The primary screen's output name, for a popover asked for without a click. */
  primary(): string | null;
  /** The applets' commands in the launcher (commands.ts): fed the installed ones, answered on their connections. */
  commands?: AppletCommands;
  /** Dashi's power mode for applets with `power.mode` (power.ts); connected to the mode store once the laptop starts. */
  power?: AppletPower;
  /** Applets' controls in Control Center (controls.ts): fed the installed ones, their state from their connections. */
  controls?: AppletControls;
  /** One popover at a time with the shell's menus (popovers.ts). */
  popovers?: AppletPopovers;
  /** Extensions' views in the launcher (views.ts): their connections send trees; launcher-only ones start on use. */
  views?: ExtensionViews;
}

/** The screen a popover goes on, in points, from the compositor's `outputs`. */
export async function popoverScreen(compositor: Compositor | null, output: string | null, primary: string | null): Promise<PopoverScreen | null> {
  if (!compositor) return { name: null, width: 1280, height: 800, barHeight: barHeightNow() };
  const screens = screensOf(await compositor.outputs());
  const screen = screens.find((each) => each.name === output) ?? screens.find((each) => each.name === primary) ?? screens[0];
  if (!screen) return null;
  const width = screen.frame?.width ?? Math.round(screen.width / screen.scale);
  const height = screen.frame?.height ?? Math.round(screen.height / screen.scale);
  // The bar's row now: it follows the text size (D1252).
  return { name: screen.name, width, height, barHeight: barHeightNow() };
}

/**
 * Under the popover, over everything else below the bar: a click on it closes the popover.
 * The bar stays clickable, so the item again also closes it (connection.ts). It also draws
 * the popover's frame, regular glass under the applet's own surface (LA-4, D784): an applet
 * can't wear a material itself, so the shell frames it.
 */
function popoverCatcher(openOverlay: OpenOverlay): AppletContext["catcher"] {
  return (placement: Placement, onOutside: () => void) => {
    // Under the bar's row now (D1252); the frame is placed from the same.
    const barHeight = barHeightNow();
    const handle = openOverlay(
      {
        title: "Applet popover",
        width: 1,
        height: 1,
        surface: {
          layer: "top",
          anchor: ["top", "bottom", "left", "right"],
          exclusiveZone: -1,
          margin: { top: barHeight },
          keyboard: "none",
          namespace: "dashi.applet-catcher",
          ...(placement.output === null ? {} : { output: placement.output }),
        },
      },
      <View accessibilityRole="group" accessibilityLabel="Close" testID="applet-catcher" style={{ flex: 1, backgroundColor: CLEAR }} onPress={onOutside}>
        <PopoverFrame placement={placement} barHeight={barHeight} />
      </View>,
    );
    return () => handle.close();
  };
}

/** The frame round an applet's popover, on the catcher (whose top is the bar's bottom edge). */
function PopoverFrame({ placement, barHeight }: { placement: Placement; barHeight: number }) {
  const frame = popoverFrame(placement);
  return (
    <Frosted
      level="regular"
      testID="applet-popover-frame"
      // A press on the frame is the popover's, not outside it.
      onPress={() => {}}
      style={{
        position: "absolute",
        left: frame.x,
        top: frame.y - barHeight,
        width: frame.width,
        height: frame.height,
        borderRadius: POPOVER_FRAME.radius,
        shadow: SHADOW.xl,
      }}
    />
  );
}

/** Asks the person before an applet is added, or updated to ask for more. */
function consentAsker(openOverlay: OpenOverlay): (applet: InstalledApplet, update: boolean) => Promise<boolean> {
  return (applet: InstalledApplet, update: boolean): Promise<boolean> =>
    new Promise((resolve) => {
      let answered = false;
      const answer = (yes: boolean): void => {
        if (answered) return;
        answered = true;
        handle.close();
        resolve(yes);
      };
      const handle = openOverlay(
        {
          title: "Add applet",
          width: APPLET_CONSENT.width,
          height: APPLET_CONSENT.height,
          // Never the keyboard by itself: a stray Enter typed elsewhere must not answer it.
          surface: { layer: "overlay", keyboard: "on-demand", namespace: "dashi.applet-consent" },
        },
        <AppletConsentCard
          manifest={applet.manifest}
          kind={update ? "update" : "allow"}
          granted={applet.record.consent}
          signed={applet.record.source === "catalog"}
          icon={applet.manifest.icon ? join(applet.dir, applet.manifest.icon) : null}
          onAnswer={answer}
        />,
        () => answer(false),
      );
    });
}

export function startApplets({ compositor, extras, openOverlay, primary, commands, power, controls, popovers, views }: StartAppletsOptions): () => void {
  const grants = new AppletGrants(compositor);
  const context: Omit<AppletContext, "installed"> = {
    extras,
    grants,
    ...(commands ? { commands } : {}),
    ...(power ? { power } : {}),
    ...(controls ? { controls } : {}),
    ...(popovers ? { popovers } : {}),
    ...(views ? { views } : {}),
    ...(compositor ? { screens: new AppletScreens(compositor) } : {}),
    screen: (output) => popoverScreen(compositor, output, primary()),
    catcher: popoverCatcher(openOverlay),
  };
  const stopEveryone = serveApplets({ ...context, path: appletsSocketPath() });

  const askConsent = consentAsker(openOverlay);

  const runtime = process.env.XDG_RUNTIME_DIR;
  const launcher = runtime
    ? new AppletLauncher({
        root: appletsRoot(),
        dataRoot: appletDataRoot(),
        runtimeDir: runtime,
        context,
        bun: process.execPath,
        metalHost: METAL_HOST,
        runScript: fileURLToPath(new URL("../../bin/dashi-applet-run.ts", import.meta.url)),
        dashiVersion: shell.version,
        askConsent,
        onInstalled: (applets: readonly InstalledApplet[]) => {
          commands?.setInstalled(applets);
          controls?.setInstalled(applets);
        },
      })
    : null;
  // A press on the tile of an applet that isn't running starts it.
  if (launcher) controls?.setWake((id) => launcher.wake(id));
  if (launcher) views?.connect({ ensure: (id) => launcher.ensure(id), sleep: (id) => launcher.sleep(id) });
  // Dashi's own extensions (Emoji, GitHub) are built and installed first, then everything runs as installed.
  void installAllFirstParty(appletsRoot()).finally(() => launcher?.start());
  // Pulled versions are turned off even when Software isn't opened.
  const stopKillSwitch = watchKillSwitch();
  // Add-on updates that ask for nothing new install by themselves (D327); one that asks waits in Packages.
  const stopQuietUpdates = watchQuietUpdates(addOnsFor());
  return () => {
    stopKillSwitch();
    stopQuietUpdates();
    stopEveryone();
    launcher?.stop();
  };
}
