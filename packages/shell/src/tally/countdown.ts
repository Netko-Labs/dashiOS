/** How what is on air is said and marked: its countdown's words, and the dot in its own colour (CO-12, D844). */

import { RISTRETTO_NEUTRALS, type RistrettoName, toneOf } from "@dashios/ui";

/** A countdown's words: "3:12", "0:00", "1:02:05"; never below zero. */
export function countdownText(until: number, now: number): string {
  const total = Math.max(0, Math.ceil((until - now) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

/** The item's words as the bar and Glance say them: its label, and the time left when it counts down. */
export function onAirWords(item: { label: string; countdown?: number }, now: number): string {
  return item.countdown === undefined ? item.label : `${item.label} ${countdownText(item.countdown, now)}`;
}

/**
 * The dot before what is on air (the bar's capsule, a card's "Now" tag; CO-12, D844): the holder's own colour (a
 * timer sky, music pink, an agent mauve), its Light tone by day and its Dark tone by night; the text for a holder
 * with no colour of its own.
 */
export function onAirDot(item: { colour: RistrettoName | null } | null, dark: boolean): string {
  return item?.colour ? toneOf(item.colour, dark).mark : RISTRETTO_NEUTRALS[dark ? "dark" : "light"].text;
}
