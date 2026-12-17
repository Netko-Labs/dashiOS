/**
 * The sheet that sets a PIN: its digits, then the same again. Like the
 * password's (sheet.tsx) it is a surface of its own over Settings, so an agent
 * working in the window neither sees it nor types into it. It only chooses
 * the PIN: setting it asks for the password, on polkit's sheet, after this one.
 */

import { ALERT_WINDOW, FormSheet, isPin, PIN_LENGTH, PinPad, RADIUS, TYPE, useColors } from "@dashi/ui";
import { Text, View } from "@mirinjs/metal";
import { useState } from "react";
import type { PasswordSheetPlace } from "./sheet.tsx";

const CHOOSE = `Choose ${PIN_LENGTH.shortest} to ${PIN_LENGTH.longest} digits.`;
const AGAIN = "Type it again.";
const DIFFERENT = "The PINs don't match. Choose one again.";

export interface PinSheetProps {
  onChosen: (pin: string) => void;
  onClose: () => void;
  place?: PasswordSheetPlace;
}

export function PinSheet({ onChosen, onClose, place = "screen" }: PinSheetProps) {
  const colors = useColors();
  const [typed, setTyped] = useState("");
  /** The one typed first, while it is asked for again. */
  const [first, setFirst] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = (pin: string) => {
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
  const sheet = (
    <FormSheet
      testID="pin-sheet"
      title={first === null ? "Set PIN" : "Set PIN: once more"}
      place={place}
      keys={false}
      {...(place === "window" ? { hang: ALERT_WINDOW.strip } : {})}
      buttons={[{ label: "Cancel", testID: "pin-cancel", onPress: onClose, cancel: true }]}
    >
      <PinPad
        testID="pin"
        value={typed}
        onChangeValue={(value) => {
          setTyped(value);
          setProblem(null);
        }}
        onSubmit={submit}
        onCancel={onClose}
      />
      <View testID="pin-hint" style={{ alignItems: "center" }}>
        <Text style={{ fontSize: TYPE.caption.size, lineHeight: TYPE.caption.line, color: problem ? colors.error : colors.textMuted }}>
          {problem ?? (first === null ? CHOOSE : AGAIN)}
        </Text>
      </View>
    </FormSheet>
  );
  // Over Settings the scrim takes the window's rounded corners.
  return place === "window" ? <View style={{ flex: 1, borderRadius: RADIUS.sheet, overflow: "hidden" }}>{sheet}</View> : sheet;
}
