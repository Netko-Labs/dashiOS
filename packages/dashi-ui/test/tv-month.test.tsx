/** A month and a list on an app's page on a TV (D1719): the ring's steps, what a day shows, and the rows that fit. */

import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { type Day, dayKey } from "../src/month-math.ts";
import { monthStep, TV_LIST, TvList, type TvListRow, TvMonth, TvPage } from "../src/tv/index.ts";
import { fakeHost, layOut } from "./host.ts";
import { settle } from "./support/time.ts";

test("the ring goes a day sideways and a week up or down", () => {
  expect([monthStep("left"), monthStep("right"), monthStep("up"), monthStep("down")]).toEqual([-1, 1, -7, 7]);
});

async function shown(children: React.ReactNode) {
  const host = fakeHost();
  const root = render(
    <TvPage title="December 2026" where="Friday, December 18" time="9:41" hint="Center opens the day" onKey={() => {}}>
      {children}
    </TvPage>,
    host.transport,
  );
  await settle();
  layOut(host, root.nodeId("tv-page"), 1920, 1080);
  await settle();
  const shows = (testID: string): boolean => root.nodeId(testID) !== undefined;
  const says = (words: string): boolean => host.last().includes(JSON.stringify(words));
  return { root, host, shows, says };
}

const rows = (count: number): TvListRow[] => Array.from({ length: count }, (_, index) => ({ id: `r${index}`, name: `Event ${index}`, about: `${index}:00` }));

test("a month shows its weeks from the region's first day, today, the marked days and the ring", async () => {
  const pressed: Day[] = [];
  const { root, host, shows, says } = await shown(
    <TvMonth
      year={2026}
      month={11}
      today={{ year: 2026, month: 11, date: 18 }}
      chosen={{ year: 2026, month: 11, date: 21 }}
      firstWeekday={1}
      locale="en-US"
      marked={new Set(["2026-12-24", "2026-11-30"])}
      onPress={(day) => pressed.push(day)}
    >
      <TvList rows={[]} at={null} empty={["Nothing on this day"]} onPress={() => {}} />
    </TvMonth>,
  );
  // December 2026 from a Monday: November 30 to January 3, five weeks.
  expect([shows("tv-day-2026-11-30"), shows("tv-day-2026-12-01"), shows("tv-day-2027-01-03"), shows("tv-day-2027-01-04"), shows("tv-day-2026-11-29")]).toEqual([
    true,
    true,
    true,
    false,
    false,
  ]);
  expect([shows("tv-today"), shows("tv-mark-2026-12-24"), shows("tv-mark-2026-11-30"), shows("tv-mark-2026-12-25"), shows("tv-ring")]).toEqual([
    true,
    true,
    true,
    false,
    true,
  ]);
  // The letters start on Monday, and the chosen day is the one said to be selected.
  expect(host.last().indexOf('"M"')).toBeLessThan(host.last().indexOf('"S"'));
  expect(says("Monday, December 21, 2026")).toBe(true);
  expect(says("Nothing on this day")).toBe(true);
  host.emit({ type: "press", nodeId: root.nodeId("tv-day-2026-12-24") ?? "" } as Parameters<typeof host.emit>[0]);
  await settle();
  expect(pressed.map(dayKey)).toEqual(["2026-12-24"]);
  root.unmount();
});

test("a month with the ring elsewhere draws none", async () => {
  const { root, shows } = await shown(<TvMonth year={2026} month={1} chosen={null} onPress={() => {}} />);
  // February 2026 starts on a Sunday and is four weeks: nothing of January or March.
  expect([shows("tv-day-2026-02-01"), shows("tv-day-2026-02-28"), shows("tv-day-2026-01-31"), shows("tv-day-2026-03-01"), shows("tv-ring")]).toEqual([
    true,
    true,
    false,
    false,
    false,
  ]);
  root.unmount();
});

test("a walked list shows the rows round the ring", async () => {
  const pressed: number[] = [];
  const at = TV_LIST.shown + 1;
  const { root, host, shows, says } = await shown(<TvList heading="Today" rows={rows(9)} at={at} onPress={(index) => pressed.push(index)} />);
  expect([
    says("Today"),
    shows("tv-row-r1"),
    shows("tv-row-r2"),
    shows(`tv-row-r${at}`),
    shows(`tv-row-r${at + 1}`),
    shows("tv-ring"),
    shows("tv-list-more"),
  ]).toEqual([true, false, true, true, false, true, false]);
  host.emit({ type: "press", nodeId: root.nodeId(`tv-row-r${at}`) ?? "" } as Parameters<typeof host.emit>[0]);
  await settle();
  expect(pressed).toEqual([at]);
  root.unmount();
});

test("a list that is only read keeps its last line for the rest", async () => {
  const { root, shows, says } = await shown(<TvList rows={rows(9)} at={null} more={(count) => `${count} more`} onPress={() => {}} />);
  const last = TV_LIST.shown - 1;
  expect([shows("tv-row-r0"), shows(`tv-row-r${last - 1}`), shows(`tv-row-r${last}`), shows("tv-ring"), says(`${9 - last} more`)]).toEqual([
    true,
    true,
    false,
    false,
    true,
  ]);
  root.unmount();
});

test("a list that fits says nothing of more, and one with no rows says what it was given", async () => {
  const fits = await shown(<TvList rows={rows(TV_LIST.shown)} at={null} more={(count) => `${count} more`} onPress={() => {}} />);
  expect([fits.shows(`tv-row-r${TV_LIST.shown - 1}`), fits.shows("tv-list-more")]).toEqual([true, false]);
  fits.root.unmount();
  const none = await shown(<TvList heading="Tomorrow" rows={[]} at={null} empty={["Nothing on this day"]} onPress={() => {}} />);
  expect([none.says("Tomorrow"), none.says("Nothing on this day")]).toEqual([true, true]);
  none.root.unmount();
});
