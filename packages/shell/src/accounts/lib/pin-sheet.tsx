/**
 * The sheet that sets a PIN: its digits, then the same again. Like the
 * password's (sheet.tsx) it is a surface of its own over Settings, so an agent
 * working in the window neither sees it nor types into it. It only chooses
 * the PIN: setting it asks for the password, on polkit's sheet, after this one.
 */

import { ALERT_WINDOW, FormSheet, PinPad, RADIUS, TYPE, useColors } from "@dashi/ui";
import { Text, View } from "@mirinjs/metal";
import { useNewPin } from "../new-pin.ts";
import type { PasswordSheetPlace } from "./sheet.tsx";

export interface PinSheetProps {
  onChosen: (pin: string) => void;
  onClose: () => void;
  place?: PasswordSheetPlace;
}

export function PinSheet({ onChosen, onClose, place = "screen" }: PinSheetProps) {
  const colors = useColors();
  const pin = useNewPin(onChosen);
  const sheet = (
    <FormSheet
      testID="pin-sheet"
      title={pin.again ? "Set PIN: once more" : "Set PIN"}
      place={place}
      keys={false}
      {...(place === "window" ? { hang: ALERT_WINDOW.strip } : {})}
      buttons={[{ label: "Cancel", testID: "pin-cancel", onPress: onClose, cancel: true }]}
    >
      <PinPad testID="pin" value={pin.typed} onChangeValue={pin.type} onSubmit={pin.submit} onCancel={onClose} />
      <View testID="pin-hint" style={{ alignItems: "center" }}>
        <Text style={{ fontSize: TYPE.caption.size, lineHeight: TYPE.caption.line, color: pin.problem ? colors.error : colors.textMuted }}>{pin.words}</Text>
      </View>
    </FormSheet>
  );
  // Over Settings the scrim takes the window's rounded corners.
  return place === "window" ? <View style={{ flex: 1, borderRadius: RADIUS.sheet, overflow: "hidden" }}>{sheet}</View> : sheet;
}
