/**
 * Sign-in & PIN: automatic sign-in and the PIN, through `dashi-signin`, which asks who it is (docs/signin.md); none of
 * these lines where it isn't installed. And Lock after (D1763): how long after the screen turns off the TV locks.
 */

import type { TvSetting } from "@dashi/ui/tv";
import type { SettingsStore } from "../../../settings-app/index.ts";
import type { ChangeResult, SignIn, SignInState } from "../../../shared/accounts/index.ts";
import { beside, followAll, onOff, type Part, Said, type Step } from "./part.ts";

export interface SignInNeeds {
  signIn: SignIn;
  /** Asks for a new PIN. */
  choosePin: (onChosen: (pin: string) => void) => void;
  user: string;
  /** Where Lock after is kept (`idle.lockAfterSeconds`). */
  stores: { settings: SettingsStore };
}

/** Lock after: its steps, and the seconds after the screen goes off each means (none: never). */
export const LOCK_AFTER: readonly { words: string; seconds: number | undefined }[] = [
  { words: "Never", seconds: undefined },
  { words: "When the screen turns off", seconds: 0 },
  { words: "15 minutes later", seconds: 15 * 60 },
  { words: "1 hour later", seconds: 3600 },
];

const PIN_WORDS = { none: "Not set", set: "Set", off: "Off until the password is given" } as const;

export class SignInPart implements Part {
  private state: SignInState | null = null;
  private readonly said = new Said();

  constructor(private readonly needs: SignInNeeds) {}

  subscribe = (listener: () => void): (() => void) => followAll(this.said, this.needs.stores.settings)(listener);

  /** The PIN and automatic sign-in as they are now; nothing else has to be asked for. */
  async refresh(): Promise<void> {
    this.said.clear();
    this.state = await this.needs.signIn.read().catch(() => null);
    this.said.tell();
  }

  lines(): readonly TvSetting[] {
    const lockAfter: TvSetting = {
      id: "lock-after",
      name: "Lock after",
      words: this.lockAfter().words,
      acts: true,
      steps: LOCK_AFTER.map((each) => each.words),
    };
    if (!this.state) return [lockAfter];
    const { pin, automatic } = this.state;
    const signsIn = this.signsIn();
    const lines: TvSetting[] = [
      { id: "automatic", name: "Sign in automatically", words: automatic === null || signsIn ? onOff(signsIn) : `As ${automatic}`, acts: true },
      { id: "pin", name: "PIN", words: PIN_WORDS[pin], acts: true, asks: true },
      ...(pin === "none" ? [] : [{ id: "pin-remove", name: "Remove the PIN", words: "", acts: true, asks: true }]),
      lockAfter,
    ];
    return lines.map((line) => this.said.over(line));
  }

  step(id: string, step: Step = 1): boolean {
    const { signIn, choosePin } = this.needs;
    if (id === "lock-after") this.stepLockAfter(step);
    else if (id === "automatic") void this.change(id, signIn.setAutomatic(!this.signsIn()));
    else if (id === "pin") choosePin((pin) => void this.change(id, signIn.setPin(pin)));
    else if (id === "pin-remove") void this.change("pin", signIn.setPin(null));
    else return false;
    return true;
  }

  private lockAfter(): (typeof LOCK_AFTER)[number] {
    const seconds = this.needs.stores.settings.getSnapshot().data.idle.lockAfterSeconds;
    return LOCK_AFTER.find((each) => each.seconds === seconds) ?? { words: `${Math.round((seconds ?? 0) / 60)} minutes later`, seconds };
  }

  private stepLockAfter(step: Step): void {
    const at = LOCK_AFTER.findIndex((each) => each.seconds === this.lockAfter().seconds);
    const next = beside(LOCK_AFTER, at < 0 ? 0 : at, step);
    if (next) this.needs.stores.settings.patch("idle", { lockAfterSeconds: next.seconds });
  }

  private signsIn = (): boolean => this.state?.automatic === this.needs.user;

  /** A change that asks who it is first, on polkit's prompt. */
  private async change(id: string, asked: Promise<ChangeResult>): Promise<void> {
    this.said.set(id, "Waiting for the password");
    const result = await asked.catch((): ChangeResult => ({ ok: false, message: "That could not be changed." }));
    await this.refresh();
    if (!result.ok) this.said.set(id, result.message);
  }
}
