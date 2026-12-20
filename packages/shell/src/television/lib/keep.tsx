/**
 * "Keep this resolution?" on a TV: the desktop's question after a change that could leave the screen unreadable
 * (display-config's trial), asked over the whole screen and answered with the remote. It counts down; with no answer
 * the screen goes back by itself, so a picture the TV can't show needs nobody to answer (decisions.md D1756).
 */

import { type TvKey, TvPage, TvQuestion } from "@dashi/ui/tv";
import { type ReactNode, useEffect, useState } from "react";
import type { AskToKeep, KeepAsk } from "../../display-config/index.ts";
import type { OpenOverlay } from "../../overlay.tsx";
import { covering, type TvScreen } from "./covering.ts";

const BUTTONS = [
  { id: "back", words: "Go Back" },
  { id: "keep", words: "Keep" },
];
const TICK_MS = 250;

const secondsLeft = (deadline: number): number => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));

/** The ring starts on Keep: a person who can read it says so with Center; one who can't waits. */
export function keepStep(at: number, key: TvKey): { at: number; answer?: boolean } {
  if (key.kind === "back" && !key.held) return { at, answer: false };
  if (key.kind === "choose" && !key.held) return { at, answer: at === 1 };
  if (key.kind === "move" && (key.direction === "left" || key.direction === "right")) return { at: key.direction === "left" ? 0 : 1 };
  return { at };
}

function TvKeep({ ask }: { ask: KeepAsk }): ReactNode {
  const [at, setAt] = useState(1);
  const [left, setLeft] = useState(() => secondsLeft(ask.deadline));
  useEffect(() => {
    const timer = setInterval(() => setLeft(secondsLeft(ask.deadline)), TICK_MS);
    return () => clearInterval(timer);
  }, [ask.deadline]);
  const onKey = (key: TvKey): void => {
    const next = keepStep(at, key);
    setAt(next.at);
    if (next.answer !== undefined) ask.answer(next.answer);
  };
  return (
    <TvPage title="Display" where={ask.summary} time="" hint="Left and Right choose · Center answers · Back goes back" onKey={onKey}>
      <TvQuestion
        question="Keep this change?"
        lines={[`Going back in ${left} ${left === 1 ? "second" : "seconds"}`]}
        buttons={BUTTONS}
        at={at}
        onPress={(index) => ask.answer(index === 1)}
      />
    </TvPage>
  );
}

/** The display trial's question, on the TV's screen. */
export const tvKeep =
  (open: OpenOverlay, screen: () => TvScreen): AskToKeep =>
  (ask) => {
    const handle = open(covering(screen(), "Keep this change?", "dashi.keep"), <TvKeep ask={ask} />);
    return () => handle.close();
  };
