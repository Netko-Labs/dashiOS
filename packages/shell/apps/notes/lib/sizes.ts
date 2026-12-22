/**
 * The page's type sizes (design.html TY-1): the body 13, the title 20, headings 20, 17 and 15, a code block's label
 * 11, at the default text size; at another they are the kit's type at that size (TY-3, D1253), so the field's words
 * and the page drawn under it (page-under.tsx) are laid out alike.
 */

import { TYPE, typeAt } from "@dashios/ui";

export const BODY_SIZE = TYPE.body.size;
export const TITLE_SIZE = TYPE.title.size;

/** The body at text size `size`. */
export const bodySize = (size = 1): number => typeAt(size).body.size;
/** The title at text size `size`. */
export const titleSize = (size = 1): number => typeAt(size).title.size;
/** A code block's label at text size `size`. */
export const captionSize = (size = 1): number => typeAt(size).caption.size;

/** The size a heading of `level` is drawn at, at text size `size`. */
export function headingSize(level: number, size = 1): number {
  const type = typeAt(size);
  return [type.title.size, type.field.size, type.heading.size][level - 1] ?? type.body.size;
}
