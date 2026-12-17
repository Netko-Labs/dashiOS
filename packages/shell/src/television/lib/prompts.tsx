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

export interface PromptPlace {
  screen: TvScreen;
  /** The wallpaper's file. */
  print: string | null;
}

const useTvTextSize = (): number => Math.min(TV_TEXT_SIZE.most, Math.max(TV_TEXT_SIZE.least, useTextSize()));

export function TvPolkit({ store, actions, screen, print }: PromptPlace & { store: SheetStore; actions: SheetActions }): ReactNode {
  const state = useSheet(store);
  const [typed, setTyped] = useState("");
  const notice = state.phase === "checking" ? "Checking…" : state.notice?.text;
  return (
    <TvPrompt
      size={screen.frame}
      textSize={useTvTextSize()}
      print={print}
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
    const { screen, print } = place();
    return {
      options: covering(screen, "Authentication required", "dashi.polkit"),
      element: <TvPolkit store={store} actions={actions} screen={screen} print={print} />,
    };
  };

export function TvNewPin({ screen, print, onChosen, onCancel }: PromptPlace & { onChosen: (pin: string) => void; onCancel: () => void }): ReactNode {
  const pin = useNewPin(onChosen);
  return (
    <TvPrompt
      size={screen.frame}
      textSize={useTvTextSize()}
      print={print}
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
export function chooseTvPin(open: OpenOverlay, { screen, print }: PromptPlace, onChosen: (pin: string) => void): OverlayHandle {
  const handle: OverlayHandle = open(
    covering(screen, "Set PIN", "dashi.pin"),
    <TvNewPin
      screen={screen}
      print={print}
      onCancel={() => handle.close()}
      onChosen={(pin) => {
        handle.close();
        onChosen(pin);
      }}
    />,
  );
  return handle;
}
