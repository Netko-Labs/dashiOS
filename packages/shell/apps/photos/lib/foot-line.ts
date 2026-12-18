/** The line at a picture's foot (model.ts): there when the picture comes and at a press, gone a moment after. */

/** It stays this long after the picture came or a button was pressed. */
export const LINE_MS = 3000;

export class FootLine {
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
    }, LINE_MS);
  }

  hide(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.shown = false;
  }
}
