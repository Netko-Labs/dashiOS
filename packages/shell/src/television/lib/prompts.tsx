/**
 * The questions that take a PIN or a password on a TV (docs/signin.md, "With a remote"; decisions.md D1712), each over
 * the whole screen: an administrator's prompt, and choosing a PIN.
 */

import { useTextSize } from "@dashi/ui";
import { TV_TEXT_SIZE, TvPrompt } from "@dashi/ui/tv";
import { type ReactNode, useState } from "react";
import { useNewPin } from "../../accounts/index.ts";
import type { OpenOverlay, OverlayHandle } from "../../overlay.tsx";
import { type DrawSheet, HINT, PIN_HINT, type SheetActions, type SheetStore, useSheet } from "../../polkit/index.ts";
import { covering, type TvScreen } from "./covering.ts";
import type { TextAsk } from "./settings/network.ts";

export interface PromptPlace {
  screen: TvScreen;
}

const useTvTextSize = (): number => Math.min(TV_TEXT_SIZE.most, Math.max(TV_TEXT_SIZE.least, useTextSize()));

export function TvPolkit({ store, actions, screen }: PromptPlace & { store: SheetStore; actions: SheetActions }): ReactNode {
  const state = useSheet(store);
  const [typed, setTyped] = useState("");
  const notice = state.phase === "checking" ? "Checking…" : state.notice?.text;
  return (
    <TvPrompt
      size={screen.frame}
      textSize={useTvTextSize()}
      question={state.message}
      about={state.users.find((user) => user.uid === state.user)?.label ?? ""}
      // A question that isn't for a secret (a one-time code) has no PIN.
      ways={{ pin: state.pin && !state.echo, password: true }}
      value={typed}
      onChangeText={setTyped}
      onSubmit={() => {
        if (typed === "") return;
        actions.submit(typed);
        setTyped("");
      }}
      onCancel={actions.cancel}
      placeholder={state.prompt}
      secure={!state.echo}
      hint={(by) => notice ?? (by === "pin" ? PIN_HINT : HINT)}
      error={state.notice?.kind === "error" && state.phase !== "checking"}
      busy={state.phase !== "prompt"}
    />
  );
}

export const tvSheet =
  (place: () => PromptPlace): DrawSheet =>
  (store, actions) => {
    const { screen } = place();
    return {
      options: covering(screen, "Authentication required", "dashi.polkit"),
      element: <TvPolkit store={store} actions={actions} screen={screen} />,
    };
  };

export function TvNewPin({ screen, onChosen, onCancel }: PromptPlace & { onChosen: (pin: string) => void; onCancel: () => void }): ReactNode {
  const pin = useNewPin(onChosen);
  return (
    <TvPrompt
      size={screen.frame}
      textSize={useTvTextSize()}
      question={pin.again ? "Once more" : "Choose a PIN"}
      about="It signs you in, unlocks the screen and allows changes"
      ways={{ pin: true, password: false }}
      value={pin.typed}
      onChangeText={pin.type}
      onSubmit={() => pin.submit(pin.typed)}
      onCancel={onCancel}
      placeholder="PIN"
      secure
      hint={() => pin.words}
      error={pin.problem}
      busy={false}
    />
  );
}

/** Asks for a new PIN. It is the caller's to set once the screen is gone: the administrator's prompt comes next. */
export function chooseTvPin(open: OpenOverlay, { screen }: PromptPlace, onChosen: (pin: string) => void): OverlayHandle {
  const handle: OverlayHandle = open(
    covering(screen, "Set PIN", "dashi.pin"),
    <TvNewPin
      screen={screen}
      onCancel={() => handle.close()}
      onChosen={(pin) => {
        handle.close();
        onChosen(pin);
      }}
    />,
  );
  return handle;
}

/** A question typed with the TV's keys (settings: a network's password, a city): the hint follows what is typed. */
export function TvAskText({ screen, ask, onDone }: PromptPlace & { ask: TextAsk; onDone: () => void }): ReactNode {
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <TvPrompt
      size={screen.frame}
      textSize={useTvTextSize()}
      question={ask.question}
      about={ask.about}
      ways={{ pin: false, password: true }}
      value={typed}
      onChangeText={(text) => {
        setTyped(text);
        setProblem(null);
      }}
      onSubmit={() => {
        const said = ask.answer(typed);
        if (said === null) onDone();
        else setProblem(said);
      }}
      onCancel={onDone}
      placeholder={ask.placeholder}
      secure={ask.secure}
      hint={() => problem ?? ask.hint(typed)}
      error={problem !== null}
      busy={false}
      matches={
        ask.matches && {
          items: ask.matches.list(typed),
          onChoose: (index) => {
            const said = ask.matches?.choose(index, typed) ?? null;
            if (said === null) onDone();
            else setProblem(said);
          },
        }
      }
    />
  );
}

/** Asks a question typed with the TV's keys over the whole screen; what is typed goes only to its `answer`. */
export function askTvText(open: OpenOverlay, { screen }: PromptPlace, ask: TextAsk): OverlayHandle {
  const handle: OverlayHandle = open(covering(screen, ask.question, "dashi.ask"), <TvAskText screen={screen} ask={ask} onDone={() => handle.close()} />);
  return handle;
}
