/**
 * Calendar on a TV, drawn (model.ts, words.ts): `@dashi/ui/tv`'s page with its month and the chosen day's list beside
 * it, a day's list, an event's page, a question or a new event's name in it. An event wears its calendar's colour, as on the desktop.
 */

import { pill, useType, WEIGHT } from "@dashi/ui";
import { TvDetail, TvList, TvMonth, TvPage, TvQuestion, TvTyping } from "@dashi/ui/tv";
import { Text, View } from "@mirinjs/metal";
import { type ReactNode, useEffect, useSyncExternalStore } from "react";
import { type Calendar, type Day, dayPart } from "../../../../src/shared/calendar/index.ts";
import { type ClockPrefs, formatTimeBare, useMinuteClock } from "../../../../src/shared/time/index.ts";
import { inkOn, tileOf } from "../colors.ts";
import { dayNumber, shortDay, weekdayShort } from "../format.ts";
import type { CalendarModel } from "../model.ts";
import { useRegionPrefs } from "../prefs.ts";
import { fromGridDay, gridDay } from "../views/mini-month.tsx";
import type { TvCalendar, TvCalendarView } from "./model.ts";
import { askWords, emptyWords, eventPage, NEW_EVENT, nearName, pageWords, rowOf } from "./words.ts";

export interface CalendarTvProps {
  model: CalendarModel;
  /** Which page is up and where the ring is: made where Calendar starts, which also tells it the day it is asked for. */
  page: TvCalendar;
  /** The calendars' folder, as a person would write it. */
  folder: string;
}

export function CalendarTv({ model, page, folder }: CalendarTvProps): ReactNode {
  const { clock: prefs, firstDay } = useRegionPrefs();
  useEffect(() => page.setFirstDay(firstDay), [page, firstDay]);
  const view = useSyncExternalStore(page.subscribe, page.getSnapshot);
  const now = useMinuteClock();
  // Midnight passed: Today moves.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `now` is the minute that passed.
  useEffect(() => model.tick(), [model, now]);
  const words = pageWords(view, prefs);
  // Beside the month a row is narrow: it says when and in which calendar, and where is on the day's page.
  const rows = view.events.map((occurrence) => rowOf(occurrence, model.calendar(occurrence.calendarId), prefs, view.level !== "month"));
  return (
    <TvPage
      title={words.title}
      where={words.where}
      time={formatTimeBare(now, prefs)}
      hint={words.hint}
      {...(words.count === null ? {} : { count: words.count })}
      onKey={(key) => page.key(key)}
    >
      {view.level === "month" ? (
        <TvMonth
          year={gridDay(view.anchor).year}
          month={gridDay(view.anchor).month}
          today={gridDay(view.today)}
          chosen={gridDay(view.selected)}
          firstWeekday={view.firstDay}
          locale={prefs.locale}
          marked={view.busy}
          onPress={(day) => page.pressDay(fromGridDay(day))}
        >
          <TvList
            heading={nearName(view.selected, view.today) ?? shortDay(view.selected, prefs)}
            rows={rows}
            at={null}
            empty={emptyWords(view, folder)}
            more={(count) => `${count} more`}
            onPress={() => page.choose(0)}
          />
        </TvMonth>
      ) : view.level === "day" ? (
        <TvList
          {...(rows.length === 0 ? { heading: NEW_EVENT.alone } : {})}
          rows={[...rows, NEW_EVENT.row]}
          at={view.row}
          onPress={(index) => page.choose(index)}
        />
      ) : view.level === "typing" ? (
        <TvTyping state={view.typing} placeholder={NEW_EVENT.placeholder} submit={NEW_EVENT.submit} onPress={(row, column) => page.pressKey(row, column)} />
      ) : (
        <Event view={view} calendar={view.event ? model.calendar(view.event.calendarId) : undefined} prefs={prefs} onPress={(index) => page.choose(index)} />
      )}
    </TvPage>
  );
}

interface EventProps {
  view: TvCalendarView;
  calendar: Calendar | undefined;
  prefs: ClockPrefs;
  onPress: (index: number) => void;
}

/** An event's page, or the question asked before it is deleted. */
function Event({ view, calendar, prefs, onPress }: EventProps): ReactNode {
  const occurrence = view.event;
  if (occurrence === null) return null;
  if (view.level === "ask") {
    const { question, lines } = askWords(occurrence, calendar);
    return <TvQuestion question={question} lines={lines} buttons={view.buttons} at={view.at} onPress={onPress} />;
  }
  const event = eventPage(occurrence, calendar, prefs);
  return (
    <TvDetail
      picture={(size) => <DayDisc day={dayPart(occurrence.start)} color={calendar?.color} size={size} prefs={prefs} />}
      summary={event.summary}
      byline={event.byline}
      status={event.status ?? undefined}
      buttons={view.buttons}
      at={view.at}
      onPress={onPress}
      facts={event.facts}
      body={event.body}
    />
  );
}

/** An event has no picture: its day on a disc in its calendar's colour, as the home's tiles wear their glyphs. */
function DayDisc({ day, color, size, prefs }: { day: Day; color: string | undefined; size: number; prefs: ClockPrefs }): ReactNode {
  const type = useType();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: pill(size),
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        // A TV's pages are Dark's.
        ...(color === undefined ? {} : { backgroundColor: tileOf(color, true) }),
      }}
    >
      <Text style={{ fontSize: type.body.size, lineHeight: type.body.line, fontWeight: WEIGHT.semibold, color: inkOn() }}>{weekdayShort(day, prefs)}</Text>
      <Text style={{ fontSize: type.figure.size, lineHeight: type.figure.line, fontWeight: WEIGHT.semibold, color: inkOn() }}>{dayNumber(day)}</Text>
    </View>
  );
}
