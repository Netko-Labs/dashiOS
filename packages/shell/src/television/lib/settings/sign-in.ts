/**
 * Sign-in & PIN: automatic sign-in and the PIN, through `dashi-signin`, which asks who it is (docs/signin.md). None of
 * these lines where it isn't installed.
 */

import type { TvSetting } from "@dashi/ui/tv";
import type { ChangeResult, SignIn, SignInState } from "../../../shared/accounts/index.ts";
import { onOff, type Part, Said } from "./part.ts";

export interface SignInNeeds {
  signIn: SignIn;
  /** Asks for a new PIN. */
  choosePin: (onChosen: (pin: string) => void) => void;
  user: string;
}

const PIN_WORDS = { none: "Not set", set: "Set", off: "Off until the password is given" } as const;

export class SignInPart implements Part {
  private state: SignInState | null = null;
  private readonly said = new Said();

  constructor(private readonly needs: SignInNeeds) {}

  subscribe = (listener: () => void): (() => void) => this.said.subscribe(listener);

  /** The PIN and automatic sign-in as they are now; nothing else has to be asked for. */
  async refresh(): Promise<void> {
    this.said.clear();
    this.state = await this.needs.signIn.read().catch(() => null);
    this.said.tell();
  }

  lines(): readonly TvSetting[] {
    if (!this.state) return [];
    const { pin, automatic } = this.state;
    const signsIn = this.signsIn();
    const lines: TvSetting[] = [
      { id: "automatic", name: "Sign in automatically", words: automatic === null || signsIn ? onOff(signsIn) : `As ${automatic}`, acts: true },
      { id: "pin", name: "PIN", words: PIN_WORDS[pin], acts: true, asks: true },
      ...(pin === "none" ? [] : [{ id: "pin-remove", name: "Remove the PIN", words: "", acts: true, asks: true }]),
    ];
    return lines.map((line) => this.said.over(line));
  }

  step(id: string): boolean {
    const { signIn, choosePin } = this.needs;
    if (id === "automatic") void this.change(id, signIn.setAutomatic(!this.signsIn()));
    else if (id === "pin") choosePin((pin) => void this.change(id, signIn.setPin(pin)));
    else if (id === "pin-remove") void this.change("pin", signIn.setPin(null));
    else return false;
    return true;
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
