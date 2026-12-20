/**
 * Lock after (Settings › Sign-in & PIN; decisions.md D1763): a TV locks a while after its screen turns off, as the
 * person chose (`idle.lockAfterSeconds`; none, never). Lighting the screen again before then stops it.
 */

export interface LockAfterNeeds {
  /** Seconds after the screen goes off; undefined never locks. */
  after: () => number | undefined;
  lock: () => void;
  locked: () => boolean;
  setTimer?: (run: () => void, ms: number) => () => void;
}

const timeout = (run: () => void, ms: number): (() => void) => {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
};

export class LockAfter {
  private cancel: (() => void) | null = null;

  constructor(private readonly needs: LockAfterNeeds) {}

  /** The screen went off (true) or came back. */
  blanked(off: boolean): void {
    this.cancel?.();
    this.cancel = null;
    const after = this.needs.after();
    if (!off || after === undefined || this.needs.locked()) return;
    const lock = () => {
      this.cancel = null;
      if (!this.needs.locked()) this.needs.lock();
    };
    if (after === 0) lock();
    else this.cancel = (this.needs.setTimer ?? timeout)(lock, after * 1000);
  }

  stop(): void {
    this.cancel?.();
  }
}
