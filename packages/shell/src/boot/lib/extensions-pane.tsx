/**
 * Settings › Extensions' source (settings-app/lib/panes/extensions.tsx): the
 * installed extensions and the person's choices about each (applets/manage.ts),
 * the consent sheet when a permission is given back, an extension's Settings…
 * sheet on a surface of its own, and Packages on its Menu bar applets page.
 */

import { join } from "node:path";
import type { InstalledApplet } from "@dashi/applet";
import { ManagedExtensions } from "../../applets/index.ts";
import { openFile } from "../../file-manager.ts";
import { type OpenOverlay, openOverlay } from "../../overlay.tsx";
import type { PaneContext } from "../../settings-app/index.ts";
import { APPLET_CONSENT, AppletConsentCard } from "../../shared/applet-store/index.ts";
import { ExtensionSettingsSheet } from "../../shared/extension-settings/index.ts";
import { openSoftwareOn, type SoftwareOpener } from "../../software/index.ts";

/** The extension settings sheet's surface: as wide as the sheet, tall enough for its rows. */
const SETTINGS_SURFACE = { width: 560, height: 600 } as const;

export interface ExtensionsPaneDeps {
  openOverlay: OpenOverlay;
  openUrl(url: string): void;
}

const SHELL: ExtensionsPaneDeps = { openOverlay, openUrl: (url) => openFile(url) };

/** Asks before one permission is given back: the consent sheet, listing only that one. */
function askAgain(openOverlay: OpenOverlay) {
  return (applet: InstalledApplet, names: readonly string[]): Promise<boolean> =>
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
          title: "Allow again",
          width: APPLET_CONSENT.width,
          height: APPLET_CONSENT.height,
          // Never the keyboard by itself: a stray Enter typed elsewhere must not answer it.
          surface: { layer: "overlay", keyboard: "on-demand", namespace: "dashi.applet-consent" },
        },
        <AppletConsentCard
          manifest={applet.manifest}
          kind="again"
          granted={applet.record.consent.filter((name) => !names.includes(name))}
          signed={applet.record.source === "catalog" || !!applet.record.authorKey}
          icon={applet.manifest.icon ? join(applet.dir, applet.manifest.icon) : null}
          onAnswer={answer}
        />,
        () => answer(false),
      );
    });
}

export function extensionsPane(packages: SoftwareOpener, deps: ExtensionsPaneDeps = SHELL): NonNullable<PaneContext["extensions"]> {
  const managed = new ManagedExtensions({ askAgain: askAgain(deps.openOverlay) });
  return {
    managed,
    openSettings: (applet) => {
      const handle = deps.openOverlay(
        {
          title: `${applet.manifest.name} settings`,
          ...SETTINGS_SURFACE,
          surface: { layer: "overlay", keyboard: "on-demand", namespace: "dashi.extension-settings" },
        },
        <ExtensionSettingsSheet applet={applet} openUrl={deps.openUrl} onClose={() => handle.close()} place="screen" />,
      );
    },
    openPackages: () => openSoftwareOn(packages, "applets"),
  };
}
