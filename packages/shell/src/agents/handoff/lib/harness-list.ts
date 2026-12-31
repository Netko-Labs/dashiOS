/**
 * The installed harnesses on the "Hand it off" rows: which come first
 * (Settings › Agents), and whether each is signed in. Each launcher open
 * looks again (a few stats); whether a harness is signed in is asked only
 * when its key changed (sign-in-key.ts), and a second after the open, off
 * its frames: asking starts the program.
 */

import {
  ANSWERERS,
  type FoundHarness,
  findHarness,
  HARNESS_IDS,
  HARNESSES,
  type HarnessId,
  hostProbe,
  type Probe,
  signedIn,
  signInKey,
} from "../../ask/index.ts";
import { harnessOrder } from "../order.ts";
import type { HandoffDeps, HandoffHarness } from "../types.ts";

/** The harnesses' words for their rows, mid-sentence: "your ChatGPT plan", "OpenCode’s configured provider" (a name keeps its capital). */
export function usesWords(id: HarnessId): string {
  const uses = HARNESSES[id].uses;
  return /^(?:Your|A|An|The)\b/.test(uses) ? uses.charAt(0).toLowerCase() + uses.slice(1) : uses;
}

const ASK_AFTER_OPEN_MS = 1_000;

const askLater = (ask: () => void): void => void setTimeout(ask, ASK_AFTER_OPEN_MS);

interface Due {
  id: HarnessId;
  where: FoundHarness;
  key: string | null;
}

export class HarnessList {
  private readonly signed = new Map<HarnessId, boolean | null>();
  /** The key each answer in `signed` was asked for. */
  private readonly asked = new Map<HarnessId, string>();
  private found: HandoffHarness[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly offSettings: () => void;

  constructor(private readonly deps: HandoffDeps) {
    this.look();
    this.offSettings = deps.options.settings.subscribe(() => this.look());
  }

  harnesses(): readonly HandoffHarness[] {
    return this.found;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Look again for harnesses (the launcher opened), and ask whether they're signed in where that may have changed. */
  refresh(): void {
    const { home, env, files } = this.deps;
    const due: Due[] = [];
    for (const id of HARNESS_IDS) {
      const where = home ? findHarness(HARNESSES[id], home, env.PATH, files) : null;
      const key = where ? signInKey(HARNESSES[id], where, home, env) : null;
      if (!where) this.forget(id);
      else if (key === null || this.asked.get(id) !== key) {
        if (key !== null) this.asked.set(id, key);
        due.push({ id, where, key });
      }
    }
    this.look();
    if (due.length > 0) (this.deps.options.askLater ?? askLater)(() => void this.ask(due));
  }

  close(): void {
    this.offSettings();
  }

  private forget(id: HarnessId): void {
    this.asked.delete(id);
    this.signed.delete(id);
  }

  private async ask(due: readonly Due[]): Promise<void> {
    const { home, env, options } = this.deps;
    await Promise.all(
      due.map(async ({ id, where, key }) => {
        let ran = true;
        const probe: Probe = async (argv) => {
          const out = await (options.probe ?? hostProbe)(argv);
          if (out.code === null) ran = false;
          return out;
        };
        const yes = await signedIn(HARNESSES[id], where, home, env, probe).catch(() => null);
        if (key !== null && this.asked.get(id) !== key) return;
        this.signed.set(id, yes);
        // It didn't run, or not in time: asked again next open.
        if (!ran) this.asked.delete(id);
      }),
    );
    this.look();
  }

  private look(): void {
    const { home, env, files, options } = this.deps;
    const installed = home ? HARNESS_IDS.filter((id) => findHarness(HARNESSES[id], home, env.PATH, files) !== null) : [];
    const agents = options.settings.getSnapshot().data.agents;
    this.found = harnessOrder(installed, agents.handOff, agents.answerer).map((id) => ({
      id,
      name: ANSWERERS[id].name,
      uses: usesWords(id),
      signedIn: this.signed.get(id) ?? null,
    }));
    for (const listener of this.listeners) listener();
  }
}
