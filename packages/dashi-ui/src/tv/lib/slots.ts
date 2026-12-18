/**
 * The two pictures a TV's whole-screen picture holds (picture.tsx): the one that shows, and unseen under it the one to
 * come, so a step shows it at once. Pure: what the two hold after the picture to show, or the one after it, changed.
 */

export interface Slots {
  a: string | null;
  b: string | null;
  front: "a" | "b";
}

const other = (slot: "a" | "b"): "a" | "b" => (slot === "a" ? "b" : "a");

/** Whether the picture to show is the one in front: what is left is only the one to come. */
export const slotsSettled = (slots: Slots, source: string | null): boolean => slots[slots.front] === source;

/**
 * One step towards showing `source` with `ahead` ready under it; `slots` itself once there. The unseen one takes the
 * picture first and comes in front on the step after, so the host has drawn it before it is seen.
 */
export function slotsFor(slots: Slots, source: string | null, ahead: string | null): Slots {
  const back = other(slots.front);
  if (slots[slots.front] === source) return slots[back] === ahead ? slots : { ...slots, [back]: ahead };
  return slots[back] === source ? { ...slots, front: back } : { ...slots, [back]: source };
}
