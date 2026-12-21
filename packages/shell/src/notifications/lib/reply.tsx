/**
 * A notification's reply (KDE's `inline-reply`, D1575), as the board draws it under Element's message: the kit's
 * one-line field with the app's placeholder ("Reply"), and a round Send at its end, an arrow up in ink. Return or
 * Send gives the words to `onReply`; an empty field sends nothing.
 */

import { ARROW_UP, GlyphButton, SPACE, TEXT_FIELD, TextField } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { useState } from "react";
import type { Notification } from "../types.ts";

/** The reply's row: the field's height. */
export const REPLY = { height: TEXT_FIELD.height, gap: SPACE.s } as const;

/** Whether a notification offers a reply field. */
/** A press that does nothing: the reply row's own, so the card under it hears none. */
const keep = (): void => undefined;

export const offersReply = (notification: Pick<Notification, "actions">): boolean => notification.actions.some((action) => action.key === "inline-reply");

export function Reply({ id, placeholder, onReply }: { id: number; placeholder?: string | undefined; onReply: (text: string) => void }) {
  const [text, setText] = useState("");
  const send = () => {
    if (text.trim() === "") return;
    onReply(text);
    setText("");
  };
  return (
    // The row takes the press: mirin's field doesn't claim it, so the card's own press (open, dismiss) would fire under it.
    <View testID={`reply:${id}`} onPress={keep} style={{ flexDirection: "row", alignItems: "center", gap: REPLY.gap, height: REPLY.height }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <TextField testID={`reply-field:${id}`} value={text} onChangeText={setText} placeholder={placeholder || "Reply"} onSubmit={send} />
      </View>
      <GlyphButton testID={`reply-send:${id}`} glyph={ARROW_UP} label="Send" tone="primary" disabled={text.trim() === ""} onPress={send} />
    </View>
  );
}
