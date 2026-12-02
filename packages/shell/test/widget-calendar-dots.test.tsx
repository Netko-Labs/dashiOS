/**
 * The Calendar widget's events wear their calendars' colours (NO-3, CO-16; D1009): a dot before each, the calendar's
 * colour as a mark (its Light tone by day, its Dark tone by night), an indicator, never a letter; without the
 * calendar service there is no dot.
 */

import { afterEach, expect, test } from "bun:test";
import { Appearance, darkColors, lightColors, toneOf } from "@dashi/ui";
import { type NativeTransport, render } from "@mirinjs/metal";
import { setCalendarBridge } from "../src/calendar/bridge.ts";
import type { Occurrence } from "../src/shared/calendar/index.ts";
import { widgetColours } from "../src/shared/inks/index.ts";
import { Card, WidgetEnvProvider, type WidgetHub } from "../src/widgets/index.ts";
import { CalendarWidget } from "../src/widgets/lib/views/calendar.tsx";
import { settle } from "./support/time.ts";

const QUIET = { holder: null, item: null, standby: [], houseDown: false, pinned: null };
const NOW = new Date(2026, 11, 1, 9, 41).getTime();

const at = (hour: number): string => `2026-12-01T${String(hour).padStart(2, "0")}:00`;
const occurrence = (uid: string, calendarId: string, hour: number, title: string): Occurrence =>
  ({ event: { uid, title, allDay: false, location: "" }, calendarId, start: at(hour), end: at(hour + 1), recurrenceId: null }) as unknown as Occurrence;

afterEach(() => setCalendarBridge(null));

async function drawn(dark: boolean): Promise<string> {
  const trees: string[] = [];
  const transport: NativeTransport = { send: (sent) => trees.push(sent), onEvent() {}, onClose() {}, simulate() {}, close() {} };
  const palette = dark ? darkColors : lightColors;
  const colours = widgetColours(dark, palette.primary, palette.onPrimary);
  const events = [occurrence("a", "work", 17, "Design review"), occurrence("b", "trips", 18, "Lisbon")];
  const hub = { occurrences: () => events } as unknown as WidgetHub;
  const env = { hub, now: NOW, hour24: false, tally: QUIET, colours, locked: false, placedKinds: [], open() {} };
  const root = render(
    <Appearance dark={dark}>
      <WidgetEnvProvider value={env}>
        <Card look={{ colours, colour: "red", air: false, houseDown: false, redact: false }} width={356} height={172}>
          <CalendarWidget size="wide" />
        </Card>
      </WidgetEnvProvider>
    </Appearance>,
    transport,
  );
  await settle();
  root.unmount();
  return trees.at(-1) ?? "";
}

test("each event leads with its calendar's colour, by day and by night", async () => {
  setCalendarBridge({
    busyDays: () => new Set(),
    colourOf: (id) => (id === "work" ? "red" : "blue"),
    occurrences: () => [],
    subscribe: () => () => {},
    getVersion: () => 0,
    openDay() {},
  });
  for (const dark of [false, true]) {
    const tree = await drawn(dark);
    expect([dark, tree.includes(`"background":"${toneOf("red", dark).mark}"`), tree.includes(`"background":"${toneOf("blue", dark).mark}"`)]).toEqual([
      dark,
      true,
      true,
    ]);
  }
});

test("without the calendar service the events have no dot", async () => {
  const tree = await drawn(false);
  expect(tree).not.toContain(`"background":"${toneOf("blue", false).mark}"`);
});
