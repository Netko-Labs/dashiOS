/**
 * The Calendar widget's events wear their calendars' colours (design.html NO-3, CO-16; decisions.md D1069): a dot
 * before each event's title in its calendar's mark (its Light tone by day, its Dark tone by night), the nearest of
 * Ristretto's fourteen to the colour the file keeps; dimmed with the card under the house lights; none while redacted.
 */

import { afterEach, expect, test } from "bun:test";
import { darkColors, lightColors, RISTRETTO } from "@dashios/ui";
import { type NativeTransport, render } from "@mirinjs/metal";
import { setCalendarBridge } from "../src/calendar/bridge.ts";
import type { Occurrence } from "../src/shared/calendar/index.ts";
import { widgetColours } from "../src/shared/inks/index.ts";
import { Card, WidgetEnvProvider, type WidgetHub } from "../src/widgets/index.ts";
import { CalendarWidget } from "../src/widgets/lib/views/calendar.tsx";
import { settle } from "./support/time.ts";

const QUIET = { holder: null, item: null, standby: [], houseDown: false, pinned: null };
const NOW = new Date(2026, 11, 1, 9, 0).getTime();

const occurrence = (uid: string, calendarId: string, hour: number): Occurrence =>
  ({
    event: { uid, title: uid, allDay: false, location: "" },
    calendarId,
    start: `2026-12-01T${hour}:00`,
    end: `2026-12-01T${hour + 1}:00`,
    recurrenceId: null,
  }) as unknown as Occurrence;

afterEach(() => setCalendarBridge(null));

/** Every dot's colour in the widget's last frame. */
async function dots(dark: boolean, look: { houseDown?: boolean; redact?: boolean } = {}): Promise<string[]> {
  let last = "";
  const transport: NativeTransport = { send: (sent) => void (last = sent), onEvent() {}, onClose() {}, simulate() {}, close() {} };
  const palette = dark ? darkColors : lightColors;
  const colours = widgetColours(dark, palette.primary, palette.onPrimary);
  const events = [occurrence("Design review", "work", 17), occurrence("Lisbon", "home", 18)];
  setCalendarBridge({
    busyDays: () => new Set(),
    occurrences: () => events,
    colourOf: (id) => (id === "work" ? "red" : id === "home" ? "blue" : null),
    subscribe: () => () => {},
    getVersion: () => 0,
    openDay() {},
  });
  const hub = { occurrences: () => events } as unknown as WidgetHub;
  const env = { hub, now: NOW, hour24: true, tally: QUIET, colours, locked: false, placedKinds: [], open() {} };
  const root = render(
    <WidgetEnvProvider value={env}>
      <Card look={{ colours, colour: "red", air: false, houseDown: look.houseDown ?? false, redact: look.redact ?? false }} width={364} height={172}>
        <CalendarWidget size="wide" />
      </Card>
    </WidgetEnvProvider>,
    transport,
  );
  await settle();
  const ids = [root.nodeId("event-dot:0"), root.nodeId("event-dot:1")].filter((id): id is string => typeof id === "string");
  const found = new Map<string, string>();
  const walk = (node: unknown): void => {
    if (typeof node !== "object" || node === null) return;
    const { props, children } = node as { props?: { id?: string; background?: string }; children?: unknown[] };
    if (props?.id !== undefined && ids.includes(props.id)) found.set(props.id, props.background ?? "");
    for (const child of children ?? []) walk(child);
  };
  walk(JSON.parse(last));
  root.unmount();
  return ids.map((id) => found.get(id) ?? "");
}

test("each event's dot is its calendar's colour, by day its Light tone and by night its Dark tone", async () => {
  expect(await dots(false)).toEqual([RISTRETTO.red.light, RISTRETTO.blue.light]);
  expect(await dots(true)).toEqual([RISTRETTO.red.dark, RISTRETTO.blue.dark]);
});

test("under the house lights the dots dim with the card; redacted, there are none", async () => {
  const colours = widgetColours(false, lightColors.primary, lightColors.onPrimary);
  expect(await dots(false, { houseDown: true })).toEqual([colours.dimMark.red, colours.dimMark.blue]);
  expect(await dots(false, { redact: true })).toEqual([]);
});
