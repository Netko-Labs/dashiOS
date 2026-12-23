/**
 * The two steps (LK-13, decisions.md D1832) and what the keys do in them: any key leaves the rest, ← and → choose who
 * logs in while nothing is typed, Esc goes back. It lives outside React, so a screen unplugged midway loses neither
 * the step, the person, nor what was typed.
 *
 * PAM is asked only once something is typed or Return is pressed, never on choosing: an account without a password is
 * let in the moment it is asked, and passing over it with an arrow must not log it in.
 */

import type { LoginStep } from "@dashios/ui";
import type { WindowKeyInfo } from "@mirinjs/metal";
import { type Login, type LoginState, PASSWORD_PROMPT } from "./greetd/index.ts";
import { commandFor, type Session } from "./sessions.ts";
import { Store } from "./store.ts";
import type { User } from "./users.ts";

export interface SignInState {
  step: LoginStep;
  user: User | null;
  session: Session;
  /** What is typed and not sent yet. */
  value: string;
  login: LoginState;
}

export interface SignInOptions {
  users: readonly User[];
  sessions: readonly Session[];
  user: User | null;
  session: Session;
  login: Pick<Login, "begin" | "cancel" | "choose" | "answer">;
}

/** The character a key types, or "". */
const typedBy = (key: WindowKeyInfo): string => (key.text && key.text.length === 1 && key.text >= " " && !key.ctrl && !key.meta ? key.text : "");

const report = (error: unknown): void => console.error("dashi-greeter: login:", error);

export class SignIn extends Store<SignInState> {
  private readonly users: readonly User[];
  private readonly sessions: readonly Session[];
  private readonly login: SignInOptions["login"];
  /** Return was pressed before PAM asked: what is typed goes as soon as it does. */
  private isSubmitted = false;

  constructor({ users, sessions, user, session, login }: SignInOptions) {
    super({ step: "rest", user, session, value: "", login: { kind: "idle" } });
    this.users = users;
    this.sessions = sessions;
    this.login = login;
  }

  /** greetd is on its way to a yes or a no: who logs in can't change now. */
  private get isBusy(): boolean {
    const { kind } = this.get().login;
    return kind === "checking" || kind === "started";
  }

  private put(change: Partial<SignInState>): void {
    this.set({ ...this.get(), ...change });
  }

  /** What greetd's side says now. */
  readonly heard = (login: LoginState): void => {
    this.put({ login });
    if (login.kind === "prompt" && login.secret && this.isSubmitted) this.submit();
  };

  /** A key no field took: every key at rest, and those before the first character is typed. */
  readonly key = (key: WindowKeyInfo): void => {
    const { step, value } = this.get();
    const typed = typedBy(key);
    if (step === "rest") {
      if (key.key === "escape") return;
      this.wake();
      if (typed.trim()) this.type(typed);
      return;
    }
    if (key.key === "escape") return this.back();
    if (key.key === "enter") return this.submit();
    if (value === "" && key.key === "left") return this.move(-1);
    if (value === "" && key.key === "right") return this.move(1);
    if (typed) this.type(value + typed);
  };

  readonly wake = (): void => this.put({ step: "sign-in" });

  readonly back = (): void => {
    if (this.isBusy) return;
    this.forget();
    this.put({ step: "rest" });
  };

  readonly choose = (name: string): void => {
    const user = this.users.find((each) => each.name === name);
    if (!user || user === this.get().user || this.isBusy) return;
    this.forget();
    this.put({ user });
  };

  private move(by: 1 | -1): void {
    const { user } = this.get();
    if (!user) return;
    const count = this.users.length;
    const next = this.users[(this.users.indexOf(user) + by + count) % count];
    if (next) this.choose(next.name);
  }

  /** What is typed so far; the first character asks PAM. Typed while a password is checked, it waits for the answer. */
  readonly type = (value: string): void => {
    const { login } = this.get();
    if (login.kind === "started") return;
    this.isSubmitted = false;
    this.put({ value });
    if (value !== "" && (login.kind === "idle" || login.kind === "error")) this.begin();
  };

  readonly submit = (): void => {
    const { login, value } = this.get();
    switch (login.kind) {
      case "started":
        return;
      case "prompt":
        this.isSubmitted = false;
        if (value === "" && login.secret && login.message === PASSWORD_PROMPT) return;
        this.put({ value: "" });
        void this.login.answer(value).catch(report);
        return;
      default:
        this.isSubmitted = value !== "";
        if (login.kind === "idle" || login.kind === "error") this.begin();
    }
  };

  /** The next session to start, round in a loop. */
  readonly nextSession = (): void => {
    const { session, login } = this.get();
    if (login.kind === "started") return;
    const next = this.sessions[(this.sessions.indexOf(session) + 1) % this.sessions.length] ?? session;
    this.put({ session: next });
    this.login.choose(commandFor(next));
  };

  private begin(): void {
    const { user, session } = this.get();
    if (user) void this.login.begin(user.name, commandFor(session)).catch(report);
  }

  private forget(): void {
    this.isSubmitted = false;
    this.put({ value: "" });
    if (this.get().login.kind !== "idle") void this.login.cancel().catch(report);
  }
}
