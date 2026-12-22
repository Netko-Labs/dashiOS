/**
 * Signing in on one screen (LK-4, LK-5; decisions.md D988): the password typed, its check, and what the line
 * under the field says. Enter checks it (the controller enforces the waits after misses); a wrong one empties
 * the field, turns its edge red's ink at once, says why and shakes it in two damped beats while the face nods
 * "no" (the jelly "no": 340 ms in all, none under Reduce Motion; M3, D1193). A press
 * on a card waits for the password and then opens what it asked ("Unlock to open Calendar"). While a password
 * is checked the lock doesn't go back to rest.
 */

import { LOCK_SCREEN } from "@dashios/ui";
import { useState } from "react";
import type { Verdict } from "./attempts.ts";
import { useFrames } from "./frames.ts";
import { nodAt, shakeAt } from "./motion.ts";
import type { LockScene } from "./scene.ts";

/** The line under the field for each moment. */
export const HINTS = {
  idle: "Type your password",
  checking: "Checking…",
  wrong: "Wrong password. Try again.",
  waiting: "Wait a moment…",
} as const;

export type SignInStatus = keyof typeof HINTS;

/** What a press asked for, waiting on the password. */
export type Pending = { label: string; run: () => void } | null;

export interface SignIn {
  password: string;
  status: SignInStatus;
  hint: string;
  shake: number;
  /** The face's nod with the field's shake (M3's jelly "no"). */
  nod: number;
  type: (text: string) => void;
  submit: () => Promise<void>;
  /** Forget what was typed (back to rest). */
  clear: () => void;
  pending: Pending;
  setPending: (pending: Pending) => void;
}

export interface SignInNeeds {
  scene: LockScene;
  onSubmit: (password: string) => Promise<Verdict>;
  waitMs: () => number;
  reduced: boolean;
}

export function useSignIn({ scene, onSubmit, waitMs, reduced }: SignInNeeds): SignIn {
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<SignInStatus>("idle");
  const [pending, setPending] = useState<Pending>(null);
  const [wrongAt, setWrongAt] = useState<number | null>(null);
  const shaking = wrongAt !== null && !reduced && Date.now() - wrongAt < LOCK_SCREEN.motion.wrongMs;
  const now = useFrames(shaking);
  const submit = async (): Promise<void> => {
    if ((status !== "idle" && status !== "wrong") || password === "") return;
    scene.hold(true);
    try {
      const wait = waitMs();
      if (wait > 0) {
        setStatus("waiting");
        await Bun.sleep(wait);
      }
      setStatus("checking");
      const verdict = await onSubmit(password);
      // Busy or still waiting: keep what was typed, try again on Enter.
      if (verdict === "busy" || verdict === "wait") return setStatus("idle");
      setPassword("");
      setStatus(verdict === "right" ? "idle" : "wrong");
      if (verdict === "wrong") setWrongAt(Date.now());
      // Unlocked: what the press asked for, and nothing else.
      if (verdict === "right" && pending) {
        pending.run();
        setPending(null);
      }
    } finally {
      scene.hold(false);
    }
  };
  const hint = status === "idle" && pending ? `Unlock to open ${pending.label}` : HINTS[status];
  return {
    password,
    status,
    hint,
    shake: wrongAt === null ? 0 : shakeAt(now - wrongAt, reduced),
    nod: wrongAt === null ? 0 : nodAt(now - wrongAt, reduced),
    type: (text) => {
      scene.touch();
      setPassword(text);
      if (status === "wrong") setStatus("idle");
    },
    submit,
    clear: () => {
      setPassword("");
      setStatus("idle");
      setPending(null);
    },
    pending,
    setPending,
  };
}
