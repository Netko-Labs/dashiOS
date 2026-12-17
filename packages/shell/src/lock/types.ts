import type { AccessChoices, PowerAction } from "@dashi/ui";
import type { ReactNode } from "react";

/** What became of an answer. `busy`: another is being checked; `wait`: too soon after wrong ones. */
export type Verdict = "right" | "wrong" | "busy" | "wait";

/** What a lock screen that isn't the desktop's is given (a TV's, television/lib/lock.tsx). */
export interface LockFace {
  /** The screen the person's keys are on; the others only cover theirs. */
  main: boolean;
  name: string;
  picture?: string | undefined;
  access: { subscribe(listener: () => void): () => void; get(): AccessChoices };
  onAccess: (change: Partial<AccessChoices>) => void;
  onPower: (what: PowerAction) => void;
  onSubmit: (answer: string) => Promise<Verdict>;
  /** Milliseconds until the next try is allowed. */
  waitMs: () => number;
}

/** A lock that is a TV's. */
export interface LockLooks {
  draw: (face: LockFace) => ReactNode;
  /** Whether an answer is the person's: their password, or their PIN. */
  check: (answer: string, isPassword: (answer: string) => Promise<boolean>) => Promise<boolean>;
}
