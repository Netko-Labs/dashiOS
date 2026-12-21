/**
 * Where the lock puts things on a screen `width` × `height` points (LK-1, LK-4, LK-6, LK-9; @dashios/ui's
 * `LOCK_SCREEN`), at rest and reaching. Pure numbers, so the places are tested without a host. The laptop's
 * screen (1097 × 686) gives the frames': the clock's figures 161 tall at 64, the cards' row at 461, your
 * face at 569; reaching, the clock 40 tall at 58 and your face at 196.
 */

import { figureInset, LOCK_SCREEN, TYPE } from "@dashios/ui";

const { rest, reach, live } = LOCK_SCREEN;

/** The clock's figures: how tall and where their top is. */
export interface ClockPlace {
  height: number;
  top: number;
}

export interface RestPlaces {
  clock: ClockPlace;
  /** The date's line top (Inter SemiBold 18 / 22), `dateAbove` over the clock's top. */
  date: number;
  /** The cards' row top: `cardsAbove` over your face. */
  cards: number;
  /** Your face's top: the face, the name and the one line `foot` above the screen's foot. */
  face: number;
}

/** The clock at rest on a screen `height` tall: `clockShare` of it, within its least and most. */
export function restClock(height: number): ClockPlace {
  const figures = Math.min(rest.clockMax, Math.max(rest.clockMin, rest.clockShare * height));
  return { height: Math.round(figures), top: Math.round(rest.clockTop * height) };
}

/** Your block at the foot, face to line: the face, the name's line, the one line, with their gaps. */
const YOU_AT_REST = rest.face + rest.nameGap + TYPE.heading.line + rest.lineGap + TYPE.body.line;

export function restPlaces(height: number): RestPlaces {
  const clock = restClock(height);
  const face = height - rest.foot - YOU_AT_REST;
  return { clock, date: clock.top - rest.dateAbove, cards: face - rest.cardsAbove - rest.card.height, face };
}

export interface ReachPlaces {
  clock: ClockPlace;
  /** Your face's top, in the middle. */
  face: number;
}

export function reachPlaces(height: number): ReachPlaces {
  return { clock: { height: reach.clock, top: Math.round(reach.clockTop * height) }, face: Math.round(reach.faceTop * height) };
}

/** Between `from` and `to`, `t` of the way. */
export const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

/** The clock part of the way from rest to reaching. */
export function clockBetween(from: ClockPlace, to: ClockPlace, t: number): ClockPlace {
  return { height: lerp(from.height, to.height, t), top: lerp(from.top, to.top, t) };
}

/** Where the line a clock's text is set on starts, so its figures' top is the place's. */
export const clockLineTop = (place: ClockPlace): number => place.top - figureInset(place.height);

/**
 * The foot's row (placement b, LK-6, LK-9): the cards, `cardGap` apart, centred on a screen `width` wide; a
 * live card takes the middle, the cards beside it (with two cards and one live thing: card, live, card).
 * The lefts of the cards in order, and the live card's left (null without one).
 */
export function footRow(width: number, cards: number, hasLive: boolean): { cards: number[]; live: number | null } {
  const card = rest.card.width;
  const gap = rest.cardGap;
  const items = hasLive ? [...Array(cards).fill(card).slice(0, 1), live.width, ...Array(cards).fill(card).slice(1)] : Array(cards).fill(card);
  const total = items.reduce((sum, each) => sum + each, 0) + gap * Math.max(0, items.length - 1);
  const lefts: number[] = [];
  let at = (width - total) / 2;
  for (const each of items) {
    lefts.push(Math.round(at));
    at += each + gap;
  }
  if (!hasLive) return { cards: lefts, live: null };
  const liveAt = cards === 0 ? 0 : 1;
  return { cards: lefts.filter((_, index) => index !== liveAt), live: lefts[liveAt] ?? null };
}

/** The live card's top in the row: centred on the cards' 84. */
export const liveTop = (cardsTop: number): number => cardsTop + (rest.card.height - live.height) / 2;
