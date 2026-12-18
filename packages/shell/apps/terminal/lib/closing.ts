/**
 * Closing a tab or a window that still runs something (a build, `ssh`,
 * `vim`) asks first: closing hangs it up, and that can't be undone. Pure:
 * which question, and its words; the view asks the engines (`running`) and
 * shows the sheet.
 */

export type CloseQuestion =
  /** One tab, its program's name ("" when it has none). */
  | { kind: "tab"; id: number; program: string }
  /**
   * The window: the programs still running in its tabs. `quit`: Terminal is
   * quitting (❖Q, Quit Terminal, logging out), not only this window closing.
   */
  | { kind: "window"; programs: readonly string[]; quit?: boolean }
  /** A tab's Close Other Tabs or Close Tabs to the Right: the tabs it closes, and what runs in them. */
  | { kind: "tabs"; ids: readonly number[]; programs: readonly string[]; which: "others" | "right" }
  /** A tab's Move Tab to New Window: the new window starts its own shell in the tab's folder, so this one closes. */
  | { kind: "move"; id: number; program: string };

export interface CloseCopy {
  title: string;
  message: string;
  confirmLabel: string;
}

/** Each tab's answer to `running`: null at the prompt. What the window's question names, in tab order. */
export function stillRunning(answers: readonly (string | null)[]): string[] {
  return answers.filter((answer): answer is string => answer !== null);
}

/**
 * What closing stops: “vim”, “vim” and “ssh”, else a count. Short enough that
 * the sheet's line never wraps onto a lone word: more than two names, or a
 * program with none, is counted instead.
 */
function stopped(programs: readonly string[]): string {
  const distinct = [...new Set(programs)];
  const named = distinct.length === programs.length && !distinct.includes("");
  if (named && distinct.length <= 2) return distinct.map((program) => `“${program}”`).join(" and ");
  return programs.length === 1 ? "a running program" : `${programs.length} running programs`;
}

export function closeCopy(question: CloseQuestion): CloseCopy {
  if (question.kind === "tab") {
    return { title: "Close this tab?", message: `Closing it stops ${stopped([question.program])}.`, confirmLabel: "Close tab" };
  }
  if (question.kind === "tabs") {
    const title = question.which === "others" ? "Close the other tabs?" : "Close the tabs to the right?";
    return { title, message: `Closing them stops ${stopped(question.programs)}.`, confirmLabel: "Close tabs" };
  }
  if (question.kind === "move") {
    return {
      title: "Move this tab?",
      message: `The new window starts a new shell, so moving it stops ${stopped([question.program])}.`,
      confirmLabel: "Move tab",
    };
  }
  if (question.quit) {
    return { title: "Quit Terminal?", message: `Quitting stops ${stopped(question.programs)}.`, confirmLabel: "Quit" };
  }
  return { title: "Close this window?", message: `Closing it stops ${stopped(question.programs)}.`, confirmLabel: "Close window" };
}
