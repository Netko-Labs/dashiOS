/**
 * What the shell tells the home while it is up: how often the TV button was pressed (each press ends its rest), the app
 * that is opening, and whether Dashi's voice band is up over it.
 */
export interface HomeSignal {
  called: number;
  /** The app chosen, until its window is there. */
  opening: string | null;
  listening: boolean;
}

export class HomeSignals {
  private now: HomeSignal = { called: 0, opening: null, listening: false };
  private readonly listeners = new Set<() => void>();

  call(): void {
    this.put({ ...this.now, called: this.now.called + 1, opening: null });
  }

  open(id: string | null): void {
    if (id !== this.now.opening) this.put({ ...this.now, opening: id });
  }

  listen(up: boolean): void {
    if (up !== this.now.listening) this.put({ ...this.now, listening: up });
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
