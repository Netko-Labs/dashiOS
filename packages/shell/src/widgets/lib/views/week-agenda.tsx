/** The wide calendar follows the local week. The unselected view tracks midnight. */
import { Button, GlyphButton, glyphs, SPACE, WeekStrip } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { useState, useSyncExternalStore } from "react";
import { calendarBridge } from "../../../calendar/bridge.ts";
import { addDays, type Day, dayOf, instantOf, type Occurrence, startOfWeek } from "../../../shared/calendar/index.ts";
import { firstDayIndex, formatTime, spanWords, useClockPrefs, weekdayNames } from "../../../shared/time/index.ts";
import { useWidgetEnv } from "../../env.tsx";
import { useCard, useRedacted } from "../../look.tsx";
import { Meta, Rule, Title, Words } from "../../parts.tsx";
import { WidgetHeading } from "./heading.tsx";

const BAR = { width: 3, height: 16 };
const noWatch = () => () => {};
const noVersion = () => 0;

function Events({ day, today }: { day: Day; today: Day }) {
  const c = useCard();
  const { now, hour24, colours } = useWidgetEnv();
  const prefs = useClockPrefs();
  const hidden = useRedacted();
  const bridge = hidden ? null : calendarBridge();
  useSyncExternalStore(bridge?.subscribe ?? noWatch, bridge?.getVersion ?? noVersion);
  if (hidden) return <Words>Unlock to view events</Words>;
  const events = (bridge?.occurrences(day, addDays(day, 1)) ?? []).filter(
    (event) => day !== today || event.event.allDay || instantOf(event.end).getTime() > now,
  );
  const rows = events.slice(0, 2);
  if (!rows.length) return <Words>No events scheduled</Words>;
  const time = (event: Occurrence) => (event.event.allDay ? "All day" : formatTime(instantOf(event.start), { ...prefs, hour24 }));

  return (
    <>
      {rows.map((event, i) => {
        const color = bridge?.colourOf(event.calendarId);
        const duration = (instantOf(event.end).getTime() - instantOf(event.start).getTime()) / 60000;
        const more = i === 1 && events.length > 2;
        return (
          <View
            key={`${event.calendarId}:${event.event.uid}:${event.start}`}
            style={{ alignSelf: "stretch", flexDirection: "row", gap: SPACE.m, alignItems: "center" }}
          >
            <View style={{ width: TIME_WIDTH, alignItems: "flex-end" }}>
              <Meta>{time(event)}</Meta>
            </View>
            <View
              testID={`event-dot:${i}`}
              style={{ ...BAR, backgroundColor: color ? (c.mark === colours.dimMark.red ? colours.dimMark : colours.mark)[color] : c.mark }}
            />
            <View style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
              <Title max={24}>{event.event.title || "Event"}</Title>
            </View>
            <View style={{ width: TIME_WIDTH, alignItems: "flex-end" }}>
              <Meta>{more ? `+${events.length - 2} more` : event.event.allDay ? "" : spanWords(duration)}</Meta>
            </View>
          </View>
        );
      })}
    </>
  );
}

const TIME_WIDTH = 64;

export function WeekAgenda() {
  const { now, locked, open } = useWidgetEnv();
  const prefs = useClockPrefs();
  const c = useCard();
  const today = dayOf(new Date(now));
  const [picked, setPicked] = useState<Day | null>(null);
  const day = picked ?? today;
  const first = firstDayIndex(prefs.locale, prefs.firstWeekday);
  const week = startOfWeek(day, first);
  const days = weekdayNames(prefs.locale, first).map((weekday, index) => {
    const id = addDays(week, index);
    const date = instantOf(id);
    return { id, weekday, date: String(date.getDate()), today: id === today, label: date.toLocaleDateString(prefs.locale, { dateStyle: "full" }) };
  });
  const month = instantOf(day).toLocaleDateString(prefs.locale, { month: "long", year: "numeric" });
  const nav = locked ? null : (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.xs }}>
      {picked && <Button testID="week-today" label="Today" look="inks" size="small" onPress={() => setPicked(null)} />}
      <GlyphButton testID="week-prev" label="Previous week" glyph={glyphs.CHEVRON_LEFT} onPress={() => setPicked(addDays(day, -7))} />
      <GlyphButton testID="week-next" label="Next week" glyph={glyphs.CHEVRON_RIGHT} onPress={() => setPicked(addDays(day, 7))} />
    </View>
  );
  const select = (next: Day) => {
    if (next === day) open({ label: "Calendar", run: () => calendarBridge()?.openDay(next) });
    else setPicked(next === today ? null : next);
  };
  return (
    <>
      <WidgetHeading app="calendar" title={month} end={nav} />
      <View style={{ marginTop: SPACE.m, marginBottom: SPACE.m }}>
        <WeekStrip days={days} disc={c.disc} onDisc={c.onDisc} selected={day} {...(locked ? {} : { onSelect: select })} />
      </View>
      <Rule />
      <View style={{ flex: 1, flexDirection: "column", alignItems: "stretch", justifyContent: "center", gap: SPACE.xs }}>
        <Events day={day} today={today} />
      </View>
    </>
  );
}
