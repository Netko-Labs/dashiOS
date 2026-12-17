/** What keeps the computer awake, and dashi-portal's sheets: the desktop's (apps.ts) and the TV's (television/main.tsx). */

import type { AppCatalog } from "../app-catalog.ts";
import { ownerPids } from "../app-menus/index.ts";
import type { Arranger } from "../arrange/index.ts";
import type { Compositor } from "../compositor/index.ts";
import type { PinStore } from "../dock/index.ts";
import { InhibitFlag, keepAwake, keepHolds, keptHolds } from "../inhibit/index.ts";
import { PortalSheets, pinNextLauncher, startPortalHost } from "../portal-host/index.ts";
import { SessionFile, sessionFile } from "../shared/session-state/index.ts";
import type { Look } from "./look.ts";
import type { Services } from "./services.ts";
import type { Guards } from "./system.ts";

export type PortalHostUp = ReturnType<typeof startPortalHost>;

interface HoldsNeeds {
  compositor: Compositor | null;
  look: Pick<Look, "idle">;
  /** Who places new windows; a sheet the portal opens is claimed from it. */
  arranger: Pick<Arranger, "place" | "claim"> | null;
  guards: Pick<Guards, "polkitLock" | "lockScreen">;
  appCatalog: Pick<AppCatalog, "notice">;
  pins: Pick<PinStore, "pin">;
  services: Services;
}

/**
 * What keeps the computer awake (inhibit/): the portal's Inhibit, through dashi-portal, and
 * org.freedesktop.ScreenSaver; idle neither blanks nor sleeps while an app holds it, and an app
 * that leaves the bus lets go. dashi-portal's dialogs hang from the windows that asked, as sheets
 * (portal-host/sheets.ts), and its "Add to Dock" pins the web app it installs.
 */
export function startHolds({ compositor, look, arranger, guards, appCatalog, pins, services }: HoldsNeeds): PortalHostUp {
  const { idle } = look;
  const { polkitLock, lockScreen } = guards;
  const holds = keepAwake();
  // The apps' holds outlive a restart of the shell (inhibit/kept.ts, D1492).
  const heldFile = sessionFile(process.env, "dashi-holds");
  const kept = heldFile ? new SessionFile(heldFile, "the apps' holds") : null;
  const before = keptHolds(kept);
  services.add("keep holds", keepHolds(holds, kept));
  idle?.holdWith({ screen: () => holds.blocks(InhibitFlag.idle), sleep: () => holds.blocks(InhibitFlag.suspend) });
  const stopFollowingHolds = holds.subscribe(() => idle?.holdsChanged());
  const portalSheets = compositor && arranger ? new PortalSheets(compositor, (window) => arranger.place(window), Date.now, ownerPids) : null;
  if (arranger && portalSheets) arranger.claim = (window) => portalSheets.claim(window);
  const portalHost = startPortalHost({
    store: holds,
    screenSaver: { locked: () => polkitLock?.isLocked ?? false, lock: () => void lockScreen?.lock(), idleSeconds: () => 0 },
    expectSheet: (title, parent) => portalSheets?.expect(title, parent) ?? false,
    kept: before,
    addToDock: (appId) =>
      void pinNextLauncher(appId, (id) => {
        appCatalog.notice(id);
        pins.pin(id);
      }),
  });
  const stopTellingScreenSavers = polkitLock?.onChange((locked) => void portalHost.then((host) => host?.lockChanged(locked))) ?? (() => {});
  services.add("keep awake", () => {
    stopFollowingHolds();
    stopTellingScreenSavers();
    void portalHost.then((host) => host?.close());
  });
  return portalHost;
}
