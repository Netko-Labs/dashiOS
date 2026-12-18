/**
 * The line at the foot of a picture or a film on the whole screen (picture.tsx, film.tsx): there when it comes and at
 * a press, gone a moment after. The app's model holds one and says `lineShown` from it.
 */

/** It stays this long after it was last shown. */
export const FOOT_LINE_MS = 3000;

export class TvFootLine {
  shown = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  /** `changed`: told when it goes by itself. */
  constructor(private readonly changed: () => void) {}

  show(): void {
    this.shown = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.shown = false;
      this.changed();
    }, FOOT_LINE_MS);
  }

  hide(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.shown = false;
  }
}
