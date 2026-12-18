/** What the catalog was asked for, kept by name: each asked once, and again only after it failed. */

import { type Answer, CatalogError } from "../../../../src/shared/software/index.ts";

export type Loaded<T> = { status: "loading" } | { status: "ready"; value: T } | { status: "failed"; offline: boolean };

export class Loads<T> {
  private readonly held = new Map<string, Loaded<T>>();
  private readonly asked = new Map<string, Promise<T | null>>();

  /** `changed`: an answer came. */
  constructor(private readonly changed: () => void) {}

  get(key: string): Loaded<T> {
    return this.held.get(key) ?? { status: "loading" };
  }

  /** The answer under `key`, or null when it can't be had; `load` runs when nothing was asked yet, or the last asking failed. */
  ask(key: string, load: () => Promise<Answer<T>>): Promise<T | null> {
    const before = this.asked.get(key);
    if (before && this.held.get(key)?.status !== "failed") return before;
    this.held.set(key, { status: "loading" });
    const asking = load().then(
      (answer) => {
        this.held.set(key, { status: "ready", value: answer.value });
        this.changed();
        return answer.value;
      },
      (error: unknown) => {
        this.held.set(key, { status: "failed", offline: error instanceof CatalogError && error.kind === "offline" });
        this.changed();
        return null;
      },
    );
    this.asked.set(key, asking);
    return asking;
  }
}
