/**
 * Closing asks first when a program runs in what closes: a tab (its ×, ❖W,
 * its menu's Close rows) or the window (❖⇧W, the close control, ❖Q, the
 * Dock's Quit, logging out). At a prompt, nothing runs in it and it closes at
 * once (closing.ts says what the question reads). Moving a tab to a new
 * window closes it here, so it asks too. A log out that was cancelled takes
 * the window's question with it; a tab's own question stays.
 */

import { useRef, useState } from "react";
import { type CloseReason, useCloseRequest, useCloseWithdrawn } from "../../../kit/index.ts";
import { type CloseQuestion, stillRunning } from "../closing.ts";
import type { Sessions } from "../sessions.ts";

export interface Closing {
  /** The question on screen, if one is asked. */
  asking: CloseQuestion | null;
  /** Keeps what the question asks about open. */
  cancel(): void;
  /** Closes what the question asks about. */
  confirm(): void;
  requestCloseTab(id: number): void;
  /** Several tabs at once: a tab's Close Other Tabs (`others`) or Close Tabs to the Right (`right`). */
  requestCloseTabs(ids: readonly number[], which: "others" | "right"): void;
  /** A tab's Move Tab to New Window: `open` makes the window, then the tab closes here. */
  requestMoveTab(id: number, open: () => void): void;
  requestCloseWindow(reason?: CloseReason): void;
}

export interface ClosingInput {
  sessions: Sessions;
  onExit(): void;
  /** Puts the keyboard back in the grid once a question is answered. */
  refocus(): void;
}

/** What runs in each of `ids`, in order: null at a prompt (and for a tab whose engine is gone). */
function runningIn(sessions: Sessions, ids: readonly number[]): Promise<(string | null)[]> {
  return Promise.all(ids.map((id) => sessions.engine(id)?.running() ?? Promise.resolve(null)));
}

/** The questions that close tabs: one, several, or one moved away. */
function tabRequests(sessions: Sessions, ask: (question: CloseQuestion) => void, moving: { current: (() => void) | null }) {
  const requestCloseTab = (id: number): void => {
    void runningIn(sessions, [id]).then(([program]) => {
      if (program === null || program === undefined) sessions.close(id);
      else ask({ kind: "tab", id, program });
    });
  };
  const requestCloseTabs = (ids: readonly number[], which: "others" | "right"): void => {
    void runningIn(sessions, ids).then((answers) => {
      const programs = stillRunning(answers);
      if (programs.length === 0) for (const id of ids) sessions.close(id);
      else ask({ kind: "tabs", ids, programs, which });
    });
  };
  const requestMoveTab = (id: number, open: () => void): void => {
    void runningIn(sessions, [id]).then(([program]) => {
      if (program === null || program === undefined) {
        open();
        sessions.close(id);
        return;
      }
      moving.current = open;
      ask({ kind: "move", id, program });
    });
  };
  return { requestCloseTab, requestCloseTabs, requestMoveTab };
}

export function useClosing({ sessions, onExit, refocus }: ClosingInput): Closing {
  const [asking, setAsking] = useState<CloseQuestion | null>(null);
  /** The window a confirmed move opens. */
  const moving = useRef<(() => void) | null>(null);
  const tabs = tabRequests(sessions, setAsking, moving);

  /** ⇧❖W, Close Window: at once when every tab is at its prompt, else after asking. */
  const requestCloseWindow = (reason: CloseReason = "close"): void => {
    void Promise.all(sessions.engines().map((each) => each.running())).then((answers) => {
      const programs = stillRunning(answers);
      if (programs.length === 0) onExit();
      else setAsking({ kind: "window", programs, ...(reason === "quit" ? { quit: true } : {}) });
    });
  };
  // The close control, ❖Q, the Dock's Quit, logging out: as Close Window, asking "Quit Terminal?" when it quits.
  useCloseRequest(requestCloseWindow);
  // The log out that asked was cancelled: "Quit Terminal?" goes with it (a tab's own question stays).
  useCloseWithdrawn(() => {
    if (asking?.kind !== "window") return;
    setAsking(null);
    refocus();
  });

  return {
    asking,
    cancel: () => {
      setAsking(null);
      moving.current = null;
      refocus();
    },
    confirm: () => {
      const current = asking;
      setAsking(null);
      if (current?.kind === "window") return onExit();
      if (current?.kind === "tabs") for (const id of current.ids) sessions.close(id);
      if (current?.kind === "move") moving.current?.();
      if (current?.kind === "tab" || current?.kind === "move") sessions.close(current.id);
      moving.current = null;
      refocus();
    },
    ...tabs,
    requestCloseWindow,
  };
}
