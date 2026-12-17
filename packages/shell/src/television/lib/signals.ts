/** What the shell tells the home while it is up: how often the TV button was pressed (each press ends its rest), and the app that is opening. */
export interface HomeSignal {
  called: number;
  /** The app chosen, until its window is there. */
  opening: string | null;
}

export class HomeSignals {
  private now: HomeSignal = { called: 0, opening: null };
  private readonly listeners = new Set<() => void>();

  call(): void {
    this.put({ called: this.now.called + 1, opening: null });
  }

  open(id: string | null): void {
    if (id !== this.now.opening) this.put({ ...this.now, opening: id });
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  readonly getSnapshot = (): HomeSignal => this.now;

  private put(next: HomeSignal): void {
    this.now = next;
    for (const listener of this.listeners) listener();
  }
}
