/** Choosing a PIN: typed, then the same again. The sheet over Settings (lib/pin-sheet.tsx) and a TV's prompt both ask so. */

import { isPin, PIN_LENGTH } from "@dashi/ui";
import { useState } from "react";

const CHOOSE = `Choose ${PIN_LENGTH.shortest} to ${PIN_LENGTH.longest} digits.`;
const AGAIN = "Type it again.";
const DIFFERENT = "The PINs don't match. Choose one again.";

export interface NewPin {
  typed: string;
  type: (text: string) => void;
  submit: (pin: string) => void;
  /** It was typed once and is asked for again. */
  again: boolean;
  /** The line under it. */
  words: string;
  /** The line says what went wrong. */
  problem: boolean;
}

export function useNewPin(onChosen: (pin: string) => void): NewPin {
  const [typed, setTyped] = useState("");
  /** The one typed first, while it is asked for again. */
  const [first, setFirst] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = (pin: string): void => {
    setTyped("");
    if (first === null) {
      setProblem(isPin(pin) ? null : CHOOSE);
      if (isPin(pin)) setFirst(pin);
      return;
    }
    if (pin === first) return onChosen(pin);
    setFirst(null);
    setProblem(DIFFERENT);
  };
  return {
    typed,
    type: (text) => {
      setTyped(text);
      setProblem(null);
    },
    submit,
    again: first !== null,
    words: problem ?? (first === null ? CHOOSE : AGAIN),
    problem: problem !== null,
  };
}
