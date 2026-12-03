/**
 * How long, in one format everywhere a span is said (decisions.md D1106): "45 min", "2 h", "1 h 59 min". No zero
 * before the minutes and no "00 min": Keep Awake's time left, the battery's, the lock's cards.
 */

/** "45 min", "2 h", "1 h 59 min" for whole minutes (none below 0). */
export function spanWords(minutes: number): string {
  const whole = Math.max(Math.round(minutes), 0);
  if (whole < 60) return `${whole} min`;
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
