/**
 * Logging someone in through greetd: open a session for them, answer what PAM
 * asks (a password, a code), and start the session they chose once PAM is
 * satisfied. A wrong answer cancels and opens a fresh session for the same
 * person, so the field is ready again. The password is sent to greetd and
 * nowhere else; it is not kept.
 *
 * Someone else can be chosen while greetd still works on the last one, so each
 * login has a number (`run`), and what comes back for an earlier one is dropped.
 */

import type { Greetd } from "./client.ts";
import type { Response } from "./lib/protocol.ts";

export type LoginState =
  /** Nobody is logging in. */
  | { kind: "idle" }
  /** PAM is at work and has asked nothing yet; `notice` is what it said ("Touch the sensor"). */
  | { kind: "opening"; notice: string | null }
  /** PAM asks something: `secret` hides what is typed. `notice` is PAM's last info or error line. */
  | { kind: "prompt"; message: string; secret: boolean; notice: string | null; wrong: boolean }
  | { kind: "checking" }
  /** In; the session is starting and the greeter is about to go. */
  | { kind: "started" }
  | { kind: "error"; message: string };

export interface SessionCommand {
  cmd: string[];
  env: string[];
}

export class Login {
  private state: LoginState = { kind: "idle" };
  private user: string | null = null;
  private session: SessionCommand | null = null;
  private notice: string | null = null;
  private run = 0;
  /** greetd holds a session of ours, to be cancelled before the next. */
  private isOpen = false;

  constructor(
    private readonly greetd: Greetd,
    private readonly onChange: (state: LoginState) => void,
  ) {}

  get current(): LoginState {
    return this.state;
  }

  /** Start over for `user`, who will get `session` once in. */
  async begin(user: string, session: SessionCommand): Promise<void> {
    const run = ++this.run;
    this.user = user;
    this.session = session;
    this.notice = null;
    this.set({ kind: "opening", notice: null });
    await this.close();
    if (run === this.run) await this.open(run, user, false);
  }

  /** Nobody after all: someone else was chosen, or the person went back. */
  async cancel(): Promise<void> {
    this.run++;
    this.user = null;
    this.set({ kind: "idle" });
    await this.close();
  }

  /** The session to start, changed after `begin` (the picker under the field). */
  choose(session: SessionCommand): void {
    this.session = session;
  }

  /** Answer the current prompt. */
  async answer(text: string): Promise<void> {
    if (this.state.kind !== "prompt") return;
    const run = this.run;
    this.set({ kind: "checking" });
    await this.handle(run, await this.greetd.send({ type: "post_auth_message_response", response: text }), false);
  }

  private async open(run: number, user: string, wrong: boolean): Promise<void> {
    this.isOpen = true;
    await this.handle(run, await this.greetd.send({ type: "create_session", username: user }), wrong);
  }

  private async close(): Promise<void> {
    if (!this.isOpen) return;
    this.isOpen = false;
    await this.greetd.send({ type: "cancel_session" }).catch(() => undefined);
  }

  private async handle(run: number, response: Response, wrong: boolean): Promise<void> {
    if (run !== this.run) return;
    switch (response.type) {
      case "auth_message":
        if (response.messageType === "info" || response.messageType === "error") {
          // Shown under the field; greetd wants these acknowledged with no answer.
          this.notice = response.message.trim() || null;
          if (this.state.kind === "opening") this.set({ kind: "opening", notice: this.notice });
          return this.handle(run, await this.greetd.send({ type: "post_auth_message_response" }), wrong);
        }
        return this.set({ kind: "prompt", message: promptText(response.message), secret: response.messageType === "secret", notice: this.notice, wrong });
      case "success":
        return this.start(run);
      case "error":
        await this.close();
        if (run !== this.run) return;
        if (response.errorType === "auth_error" && this.user) {
          this.notice = null;
          return this.open(run, this.user, true);
        }
        return this.fail(response.description || "Logging in failed.");
    }
  }

  private async start(run: number): Promise<void> {
    if (!this.session) return this.fail("No session to start.");
    // Nobody else can be chosen from here on.
    this.set({ kind: "checking" });
    const response = await this.greetd.send({ type: "start_session", cmd: this.session.cmd, env: this.session.env });
    if (run !== this.run) return;
    if (response.type === "success") return this.set({ kind: "started" });
    await this.close();
    if (run === this.run) this.fail((response.type === "error" && response.description) || "The session did not start.");
  }

  private fail(message: string): void {
    this.user = null;
    this.set({ kind: "error", message });
  }

  private set(state: LoginState): void {
    this.state = state;
    this.onChange(state);
  }
}

/** PAM's "Password: " as a field's placeholder: "Password". */
export function promptText(message: string): string {
  const text = message.trim().replace(/:$/, "").trim();
  return text || PASSWORD_PROMPT;
}

/** The plain password's prompt, which an empty answer never means anything to. */
export const PASSWORD_PROMPT = "Password";
