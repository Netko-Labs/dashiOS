/**
 * Packages (dev.dashi.software; called Software until 0.9 and Store until 0.11, D324, D1580): `bun
 * apps/software/main.tsx [host]`. Apps from Flathub (flatpak), Fedora, Terra
 * and the COPRs enabled on the machine (PackageKit), Dashi's add-ons, and
 * the system's updates.
 * Nothing installs or updates until the person clicks (or an agent asks and
 * they say yes on screen). `DASHI_SOFTWARE_FAKE=1` stands in for the package
 * tools in checks (src/shared/software/stand-in.ts). `DASHI_SOFTWARE_SEARCH` opens it
 * on a search (the launcher's "Find … in Packages"), `DASHI_SOFTWARE_PAGE`
 * on a place (`updates`: the daily update notice's Show; `applets`).
 * Menu bar applets are a section of it: the Applet Store folded in here.
 * On a TV it is a page of its own, worked with the remote (lib/tv; docs/tv/design.md, "Apps").
 */

import { powerMachine } from "../../src/shared/logind/index.ts";
import { isTelevision } from "../../src/shared/machine/television.ts";
import { powerAction } from "../../src/shared/session-power/index.ts";
import { type RunningApp, runApp } from "../kit/index.ts";
import { createServices, ServicesContext } from "./lib/services.ts";
import { STORE_LEAST } from "./lib/toolbar-fit.ts";
import { SOFTWARE_SIZE, SoftwareWindow } from "./lib/view.tsx";

const services = createServices(
  () => powerAction("restart", undefined, powerMachine),
  () => powerAction("logout", undefined, powerMachine),
);

// On a TV the remote works a view of its own (lib/tv; decisions.md D1718), loaded only there.
const Tv = isTelevision() ? (await import("./lib/tv/view.tsx")).PackagesTv : null;
let running: RunningApp | null = null;
running = runApp(
  { id: "dev.dashi.software", title: "Packages", size: SOFTWARE_SIZE, minSize: STORE_LEAST },
  <ServicesContext.Provider value={services}>
    {Tv ? (
      <Tv onLeave={() => running?.minimize()} />
    ) : (
      <SoftwareWindow initialQuery={process.env.DASHI_SOFTWARE_SEARCH?.trim() ?? ""} initialPage={process.env.DASHI_SOFTWARE_PAGE} />
    )}
  </ServicesContext.Provider>,
);
