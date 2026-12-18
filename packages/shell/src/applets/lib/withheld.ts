/**
 * What each installed applet had taken back (Settings › Extensions; install.json's `withheld`),
 * as the launcher last read it. The applets channel asks it on every message, so a permission the
 * shell itself enforces (the power mode, the screens' modes, controls, the launcher's commands, an account) is refused
 * from the moment it is taken back, on the connection that is open (connection.ts).
 */

export class WithheldStore {
  private readonly byId = new Map<string, ReadonlySet<string>>();
  private readonly listeners = new Set<(id: string) => void>();

  /** Its names now; listeners hear of a change only. */
  set(id: string, names: readonly string[]): void {
    const before = this.byId.get(id) ?? new Set<string>();
    const after = new Set(names);
    if (before.size === after.size && [...after].every((name) => before.has(name))) return;
    if (after.size === 0) this.byId.delete(id);
    else this.byId.set(id, after);
    for (const listener of [...this.listeners]) listener(id);
  }

  has(id: string, name: string): boolean {
    return this.byId.get(id)?.has(name) ?? false;
  }

  /** Hears which applet's list changed. */
  subscribe(listener: (id: string) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

/** What the channel answers a message that needs what was taken back. */
export const TAKEN_BACK = "the person took this permission back in Settings › Extensions";

/** The names the channel itself enforces: dropped from an open connection the moment they are taken back. */
const CHANNEL_NAMES = ["power.mode", "hardware.displays", "controls", "launcher.commands"] as const;

/** Calls `drop` for each of `id`'s channel names that is taken back, now and on every change; returns what stops it. */
export function followWithheld(store: Pick<WithheldStore, "has" | "subscribe">, id: string, drop: (name: string) => void): () => void {
  const look = (): void => {
    for (const name of CHANNEL_NAMES) if (store.has(id, name)) drop(name);
  };
  look();
  return store.subscribe((changed) => {
    if (changed === id) look();
  });
}
