/**
 * Calendar (dev.dashi.calendar): `bun apps/calendar/main.tsx [--day 2026-11-05]`.
 * The calendars are .ics files under ~/.local/share/dashi/calendars
 * (`DASHI_CALENDAR_DIR` moves them); this is the window on them. One Calendar
 * runs at a time: a second start tells the first and exits, and the first
 * shows the day it was given (the shell, from the notification center's month
 * or a reminder) or, given none (the Dock), stays as it is. The alerts are not
 * fired from here but by the shell (src/calendar/), so they come with this
 * window closed. On a TV it is a page of its own, worked with the remote
 * (lib/tv; docs/tv/design.md, "Apps").
 */

import { homedir } from "node:os";
import { CalendarStore, dayFromArgs, defaultRoot, listenForOpen, openInRunning, SIDECAR_FILE, watchCalendars } from "../../src/shared/calendar/index.ts";
import { isTelevision } from "../../src/shared/machine/television.ts";
import { type RunningApp, runApp } from "../kit/index.ts";
import { CALENDAR_LEAST } from "./lib/chrome.ts";
import { portalIcsChooser } from "./lib/import.ts";
import { CalendarModel } from "./lib/model.ts";
import { readPrefs } from "./lib/prefs.ts";
import { CALENDAR_SIZE, CalendarWindow } from "./lib/views/view.tsx";

const day = dayFromArgs();

// Already open: show the day there (if one was asked for) and leave.
if (await openInRunning(day)) process.exit(0);

// On a TV the remote works a view of its own (lib/tv; decisions.md D1719), loaded only there; it shows a month, and a day on its own page.
const tv = isTelevision() ? { ...(await import("./lib/tv/model.ts")), ...(await import("./lib/tv/view.tsx")) } : null;
const model = new CalendarModel(new CalendarStore(defaultRoot()), () => new Date(), day ? { day, ...(tv ? {} : { view: "day" as const }) } : undefined);
let running: RunningApp | null = null;
const page = tv ? new tv.TvCalendar(model, () => running?.minimize(), readPrefs().firstDay) : null;
if (page && day) page.open(day);

running = runApp(
  // The least size keeps every toolbar control and a week's seven columns readable (chrome.ts).
  { id: "dev.dashi.calendar", title: "Calendar", size: CALENDAR_SIZE, minSize: CALENDAR_LEAST },
  tv && page ? (
    <tv.CalendarTv model={model} page={page} folder={model.store.root.replace(homedir(), "~")} />
  ) : (
    <CalendarWindow model={model} chooser={portalIcsChooser()} />
  ),
);

// Only the sidecar changed (a calendar was hidden here or in the shell): no calendar is read again.
const onlySidecar = (names: ReadonlySet<string> | null): boolean =>
  names !== null && names.size > 0 && [...names].every((name) => name === SIDECAR_FILE || name.startsWith(`.${SIDECAR_FILE}.`));
const stopWatching = watchCalendars(model.store.root, (names) => (onlySidecar(names) ? model.reloadHidden() : model.reload()));
const stopListening = listenForOpen((requested) => {
  if (requested === null) return;
  if (page) page.open(requested);
  else model.goTo(requested, "day");
});

const finish = (): void => {
  stopWatching();
  stopListening();
};
process.on("exit", finish);
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => process.exit(0));
