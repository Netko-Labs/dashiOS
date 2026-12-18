/**
 * Calendar on a TV (docs/tv/design.md, "Apps"; decisions.md D1719): the month with the ring on a day, then that day's
 * events as a list, then one event on a page of its own, worked with the remote's directions, Center and Back. The
 * calendars, the day picked and every change are the desktop window's model; this keeps which page is up and where
 * the ring is on it, and asks in the page what the desktop asks in a sheet. An event is added by its name alone, typed
 * with the remote: it lasts the day it is added on.
 */

import {
  gridMove,
  monthStep,
  rowMove,
  TV_TYPING_START,
  type TvChoice,
  type TvDirection,
  type TvKey,
  type TvTypingState,
  type TvTypingStep,
  typingPress,
  typingStep,
} from "@dashi/ui/tv";
import { addDays, type Day, type Occurrence } from "../../../../src/shared/calendar/index.ts";
import type { Scope } from "../edits.ts";
import { onDay, viewRange } from "../layout.ts";
import type { CalendarModel } from "../model.ts";
import type { OccurrenceRef } from "../state.ts";
import { newEventTarget } from "../target.ts";

export type TvCalendarModel = Pick<
  CalendarModel,
  "subscribe" | "getSnapshot" | "occurrences" | "busy" | "moveSelection" | "goTo" | "goToday" | "deleteOccurrence" | "dismissMessages" | "addEvent" | "reveal"
>;

export type TvLevel = "month" | "day" | "event" | "ask" | "typing";

export interface TvCalendarView {
  level: TvLevel;
  /** A day of the month shown, the day with the ring, and today. */
  anchor: Day;
  selected: Day;
  today: Day;
  /** 0 Sunday … 6 Saturday: the day the weeks start on. */
  firstDay: number;
  /** The days of the month's weeks with something on them. */
  busy: ReadonlySet<Day>;
  /** The chosen day's events: all day first, then by when they start. */
  events: readonly Occurrence[];
  /** No calendar holds an event yet. */
  bare: boolean;
  /** The row with the ring on the day's page: one of `events`, or the one after them, which adds an event. */
  row: number;
  /** A new event's name as it is typed. */
  typing: TvTypingState;
  /** The event on its page, or asked about. */
  event: Occurrence | null;
  /** The event's buttons, or the question's answers, and the one with the ring. */
  buttons: readonly TvChoice[];
  at: number;
  /** The last thing that went wrong, in place of the bottom line. */
  error: string | null;
}

const DELETE: TvChoice = { id: "delete", words: "Delete…" };
const CANCEL: TvChoice = { id: "cancel", words: "Cancel" };
/** A repeat's answers are the desktop's (sheets.tsx, `ScopeSheet`); Cancel is first, under the ring. */
const ONCE: readonly TvChoice[] = [CANCEL, { id: "all", words: "Delete" }];
const REPEAT: readonly TvChoice[] = [
  CANCEL,
  { id: "this", words: "This event" },
  { id: "following", words: "This and following" },
  { id: "all", words: "All events" },
];
const SCOPES: Readonly<Record<string, Scope>> = { this: "this", following: "following", all: "all" };

const refOf = (occurrence: Occurrence): OccurrenceRef => ({
  calendarId: occurrence.calendarId,
  uid: occurrence.event.uid,
  recurrenceId: occurrence.recurrenceId,
});
const isAt = (occurrence: Occurrence, ref: OccurrenceRef): boolean =>
  occurrence.calendarId === ref.calendarId && occurrence.event.uid === ref.uid && occurrence.recurrenceId === ref.recurrenceId;

/** A day's order: what lasts all day first, then by when it starts, then by name. */
const inOrder = (a: Occurrence, b: Occurrence): number =>
  Number(b.event.allDay) - Number(a.event.allDay) || (a.start < b.start ? -1 : a.start > b.start ? 1 : 0) || a.event.title.localeCompare(b.event.title);

const sameMonth = (a: Day, b: Day): boolean => a.slice(0, 7) === b.slice(0, 7);

export class TvCalendar {
  private level: TvLevel = "month";
  private row = 0;
  private at = 0;
  private typing: TvTypingState = TV_TYPING_START;
  /** The event just added: the ring goes to it once it is among its day's. */
  private added: string | null = null;
  /** The event on its page: found again among the day's each time, since the files may change under it. */
  private shownEvent: OccurrenceRef | null = null;
  private shown: TvCalendarView;
  private readonly listeners = new Set<() => void>();
  private readonly stop: () => void;

  /** `firstDay`: the day the region's weeks start on, 0 Sunday … 6 Saturday. */
  constructor(
    private readonly model: TvCalendarModel,
    private readonly leave: () => void,
    private firstDay = 0,
  ) {
    this.shown = this.view();
    this.stop = model.subscribe(() => this.changed());
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = (): TvCalendarView => this.shown;

  close(): void {
    this.stop();
  }

  /** The region's first day changed (Language & Region). */
  setFirstDay(firstDay: number): void {
    if (firstDay === this.firstDay) return;
    this.firstDay = firstDay;
    this.changed();
  }

  /** Calendar was asked for a day (a reminder's, the home's): its page. */
  open(day: Day): void {
    this.level = "day";
    this.row = 0;
    this.model.goTo(day, "month");
    this.changed();
  }

  key(key: TvKey): void {
    // What went wrong was read: the next press takes it away.
    if (this.shown.error !== null && key.kind !== "other") this.model.dismissMessages();
    if (this.level === "typing") this.type(typingStep(this.typing, key));
    else if (key.kind === "move") this.move(key.direction);
    // A button kept down says it once: Back held would otherwise leave every page, and the app.
    else if (key.kind === "choose" && !key.held) this.choose(this.level === "month" || this.level === "day" ? this.shown.row : this.shown.at);
    else if (key.kind === "back" && !key.held) this.back();
    this.changed();
  }

  /** A pointer on a day of the month: the ring goes there and it is opened. */
  pressDay(day: Day): void {
    this.model.goTo(day, "month");
    this.level = "day";
    this.row = 0;
    this.changed();
  }

  /** A pointer on one of the keys a name is typed with. */
  pressKey(row: number, column: number): void {
    if (this.level === "typing") this.type(typingPress(this.typing, row, column));
    this.changed();
  }

  /** The row or the button at `index` chosen. */
  choose(index: number): void {
    if (this.level === "month") {
      this.level = "day";
      this.row = 0;
    } else if (this.level === "day") {
      const occurrence = this.shown.events[index];
      this.row = index;
      // The row after the day's events: a new one, named first.
      if (!occurrence) return this.name();
      this.shownEvent = refOf(occurrence);
      this.level = "event";
      this.at = 0;
    } else if (this.level === "event") {
      if (this.shown.buttons[index]?.id !== DELETE.id) return;
      this.level = "ask";
      this.at = 0;
    } else this.answer(this.shown.buttons[index]?.id);
    this.changed();
  }

  private name(): void {
    this.typing = TV_TYPING_START;
    this.level = "typing";
    this.changed();
  }

  /** A key of the name's: Back with nothing typed leaves the event unmade, the last key makes it. */
  private type(step: TvTypingStep): void {
    this.typing = step.state;
    if (step.leaves) this.level = "day";
    else if (step.submits) this.add(step.state.text.trim());
  }

  /** The event named: all of the chosen day, in the calendar the desktop would put it in (target.ts). */
  private add(title: string): void {
    const state = this.model.getSnapshot();
    const target = newEventTarget(state.calendars, state.hidden, null);
    this.level = "day";
    if (target === null || (target.reveal && !this.model.reveal(target.calendarId))) return;
    const start = `${state.selected}T00:00`;
    this.added = this.model.addEvent(target.calendarId, { title, allDay: true, start, end: `${addDays(state.selected, 1)}T00:00` })?.uid ?? null;
  }

  /** The question answered: Cancel goes back to the event, the rest delete it and go back to its day. */
  private answer(id: string | undefined): void {
    const scope = id === undefined ? undefined : SCOPES[id];
    const ref = this.shownEvent;
    this.level = "event";
    this.at = 0;
    if (scope === undefined || ref === null) return;
    // A delete that fails says why in the model, and the event's page stays.
    const left = this.shown.events.length - 1;
    if (!this.model.deleteOccurrence(ref, scope)) return;
    this.level = "day";
    // The ring stays on an event while one is left, not on the row that adds one.
    this.row = Math.max(0, Math.min(this.row, left - 1));
  }

  private move(direction: TvDirection): void {
    if (this.level === "month") this.model.moveSelection(monthStep(direction), this.firstDay);
    else if (this.level === "event" || this.level === "ask") this.at = rowMove(this.shown.at, direction, this.shown.buttons.length);
    else if (direction === "up" || direction === "down") this.row = gridMove(this.shown.row, direction, this.shown.events.length + 1, 1);
    else {
      // Sideways on a day's page: the day before, or the one after.
      this.model.moveSelection(monthStep(direction), this.firstDay);
      this.row = 0;
    }
  }

  /** Up a page; from the month, back to today's when another is shown, else out of Calendar, which stays as it is. */
  private back(): void {
    if (this.level === "ask") this.level = "event";
    else if (this.level === "event" || this.level === "typing") this.level = "day";
    else if (this.level === "day") this.level = "month";
    else if (sameMonth(this.shown.selected, this.shown.today)) this.leave();
    else this.model.goToday();
    this.at = 0;
  }

  private changed(): void {
    this.shown = this.view();
    for (const listener of [...this.listeners]) listener();
  }

  private view(): TvCalendarView {
    const state = this.model.getSnapshot();
    const { from, to } = viewRange("month", state.anchor, this.firstDay);
    const events = onDay(this.model.occurrences(this.firstDay), state.selected).sort(inOrder);
    const ref = this.shownEvent;
    const event = (this.level === "event" || this.level === "ask") && ref ? (events.find((each) => isAt(each, ref)) ?? null) : null;
    // The event went (deleted here, or its file changed): its day's page is what is left.
    if (event === null && (this.level === "event" || this.level === "ask")) this.level = "day";
    const buttons = this.level === "event" ? [DELETE] : this.level === "ask" ? (event?.recurrenceId == null ? ONCE : REPEAT) : [];
    const made = this.added === null ? -1 : events.findIndex((each) => each.event.uid === this.added);
    this.added = null;
    // The row after the last event is the one that adds one.
    this.row = made >= 0 ? made : Math.max(0, Math.min(this.row, events.length));
    return {
      level: this.level,
      anchor: state.anchor,
      selected: state.selected,
      today: state.today,
      firstDay: this.firstDay,
      busy: this.model.busy(from, to),
      events,
      bare: state.calendars.every((calendar) => calendar.events.length === 0),
      row: this.row,
      typing: this.typing,
      event,
      buttons,
      at: Math.max(0, Math.min(this.at, buttons.length - 1)),
      error: state.error,
    };
  }
}
