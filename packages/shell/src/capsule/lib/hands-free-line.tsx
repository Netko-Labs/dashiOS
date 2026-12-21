/** Dictation stays next to the work. Only the current sentence appears in this line. */
import { CAPSULE, RISTRETTO } from "@dashios/ui";
import type { DictationCommand, DictationState } from "../../shared/pill/index.ts";
import type { Common } from "./line.tsx";
import { charsIn, tail } from "./model.ts";
import { Button, Dots, Line, Separator } from "./parts.tsx";
import { useRemaining } from "./remaining.ts";

type Props = Common & {
  state: Extract<DictationState, { phase: "listening" | "paused" }>;
  send(command: DictationCommand): void;
};

export function HandsFreeLine({ state, send, colours, tailPoints, level, still }: Props) {
  const paused = state.phase === "paused";
  const seconds = useRemaining(state.endsAt, Date.now);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const compact = tailPoints < 300;
  const partial = paused || compact ? "" : tail(state.text, charsIn(tailPoints) - 22);
  return (
    <>
      <Dots
        level={paused || still ? null : level}
        color={paused ? colours.soft : colours.fill === CAPSULE.ink ? RISTRETTO.mauve.dark : RISTRETTO.mauve.ink.light}
        dim={paused}
      />
      <Line color={colours.text}>{paused ? (compact ? "Paused" : "Paused · Mic off") : "Dictating"}</Line>
      {partial && <Line color={colours.soft}>{partial}</Line>}
      {state.endsAt !== null && <Line color={colours.soft}>{clock + (compact ? "" : " left")}</Line>}
      <Separator color={colours.soft} />
      <Button label={paused ? "Resume" : "Pause"} colours={colours} onPress={() => send({ do: paused ? "resume" : "pause" })} />
      <Button label="Finish" primary colours={colours} onPress={() => send({ do: "finish" })} />
    </>
  );
}
