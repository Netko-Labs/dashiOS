/**
 * The PIN and automatic sign-in (docs/signin.md), which are root's to change:
 * `dashi-signin` does it, through `pkexec`, so polkit asks who it is first, on
 * the shell's own sheet. A PIN goes down the tool's stdin and nowhere else.
 */

import { existsSync } from "node:fs";
import { bool, maybe, nullable, obj, str } from "@dashi/shape";
import { cleanText } from "../io/index.ts";
import type { ChangeResult, PinState } from "./types.ts";

const TOOL = "/usr/libexec/dashi/dashi-signin";
const PINS = "/var/lib/dashi-signin/pins";

const STATUS = obj({ pin: bool(), pinOff: bool(), automatic: nullable(str()) });

export interface SignInState {
  pin: PinState;
  /** Who signs in without being asked. */
  automatic: string | null;
}

export interface SignIn {
  /** Null where the tool isn't installed. */
  read(): Promise<SignInState | null>;
  /** Null removes it. */
  setPin(pin: string | null): Promise<ChangeResult>;
  setAutomatic(on: boolean): Promise<ChangeResult>;
  /** Whether this is the person's PIN, or their password, which turns a PIN that was turned off on again. Nothing is asked. */
  unlocks(answer: string): Promise<boolean>;
}

/** An account's PIN now: too many wrong tries turn it off. */
export function pinState(uid: number, exists: (path: string) => boolean = existsSync): PinState {
  if (!exists(`${PINS}/${uid}`)) return "none";
  return exists(`${PINS}/${uid}.off`) ? "off" : "set";
}

/** Whether a PIN would answer for this account now. */
export const pinWorks = (uid: number, exists?: (path: string) => boolean): boolean => pinState(uid, exists) === "set";

export interface Ran {
  code: number;
  stdout: string;
  stderr: string;
}
/** Runs a command with `input` on its stdin. */
export type RunTool = (command: readonly string[], input: string) => Promise<Ran>;

/** A tool run with `input` on its stdin, as `pkexec` runs one. */
export const spawnTool: RunTool = async (command, input) => {
  const child = Bun.spawn([...command], { stdin: new TextEncoder().encode(input), stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { code, stdout, stderr };
};

/** pkexec's own statuses: the question was dismissed, or the answer was no. */
const DISMISSED = 126;
const REFUSED = 127;

function failure({ code, stderr }: Ran): string {
  if (code === DISMISSED) return "Nothing was changed.";
  if (code === REFUSED) return "Not allowed: the password or PIN was not given.";
  return cleanText(stderr.replace(/^dashi-signin: /, "")).slice(0, 160) || "That could not be changed.";
}

export function signInTool(run: RunTool = spawnTool, exists: (path: string) => boolean = existsSync): SignIn {
  const change = async (words: readonly string[], input = ""): Promise<ChangeResult> => {
    const ran = await run(["pkexec", TOOL, ...words], input);
    return ran.code === 0 ? { ok: true } : { ok: false, message: failure(ran) };
  };
  return {
    async read() {
      if (!exists(TOOL)) return null;
      const { code, stdout } = await run([TOOL, "status"], "");
      const status = code === 0 ? maybe(STATUS, parsed(stdout)) : null;
      if (status === null) return null;
      const { pin, pinOff, automatic } = status;
      return { pin: pin ? (pinOff ? "off" : "set") : "none", automatic };
    },
    setPin: (pin) => (pin === null ? change(["pin", "clear"]) : change(["pin", "set"], pin)),
    setAutomatic: (on) => change(["automatic", on ? "on" : "off"]),
    unlocks: async (answer) => (await run(["pkexec", TOOL, "unlock"], answer)).code === 0,
  };
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
