/**
 * The pieces of a note's page over its body (body.tsx): the line over it
 * and its title.
 */

import { EditableText, type Palette, SPACE, useFieldMenu, useTextScale, useTextSize, WEIGHT } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { useState } from "react";
import { titleSize } from "../sizes.ts";

/** The page's inset: the note's words, its title and the line over it share one left edge. */
export const GUTTER = 28;

/** The line over the note: one line, centred, muted. */
export function MetaLine({ text, colors }: { text: string; colors: Palette }) {
  const { type } = useTextScale();
  return (
    <View testID="meta" style={{ flexShrink: 0 }}>
      <Text numberOfLines={1} style={{ fontSize: type.caption.size, color: colors.textMuted, textAlign: "center" }}>
        {text}
      </Text>
    </View>
  );
}

/**
 * The title: it wraps as the body does (a hidden copy measures it), and Return hands the keyboard to the body. Its
 * right click opens the kit's field menu (Cut, Copy, Paste, Select All, D1702). Its
 * words are SemiBold, as every title at 20 is (TY-2): a field has no weight of its own, so one run covers them (a
 * field's runs take no Inter Display yet, so the title is Inter SemiBold, as on a host without the display face).
 */
export function Title({
  value,
  fieldKey,
  autoFocus,
  readOnly,
  onChange,
  onLeave,
  onCaret,
}: {
  value: string;
  fieldKey: string;
  autoFocus: boolean;
  readOnly: boolean;
  onChange: (title: string) => void;
  onLeave: () => void;
  /** The title has the caret (a click, a key): the body is not being edited. */
  onCaret?: () => void;
}) {
  const [measured, setMeasured] = useState(0);
  const [refused, setRefused] = useState(0);
  // Text size reaches the title (TY-3, D1253).
  const size = titleSize(useTextSize());
  const height = Math.max(size + SPACE.inset, Math.ceil(measured) + SPACE.xs);
  const edits = useFieldMenu("title", false);
  return (
    <View style={{ position: "relative", flexShrink: 0, width: "100%", height }} onContextMenu={edits.onContextMenu}>
      <View
        testID="title-measure"
        onLayout={(bounds) => setMeasured(bounds.height)}
        style={{ position: "absolute", left: 0, top: 0, right: 0, opacity: 0, flexDirection: "column" }}
      >
        <Text style={{ fontSize: size, fontWeight: WEIGHT.semibold }}>{value === "" ? " " : value}</Text>
      </View>
      <EditableText
        key={fieldKey}
        testID="title"
        multiline
        // One paragraph that wraps: Return submits, and the host hands the keyboard to the body
        // before the app hears of it, so what is typed right after is the body's, however fast.
        submitBehavior="submit"
        focusNextOnSubmit
        value={value}
        runs={value === "" ? [] : [{ start: 0, end: value.length, fontWeight: WEIGHT.semibold }]}
        valueRevision={refused}
        placeholder={readOnly ? "" : "Title"}
        autoFocus={autoFocus}
        onChangeText={(title) => (readOnly ? setRefused((n) => n + 1) : onChange(title.replace(/\n/g, " ")))}
        onKeyPress={(key) => key === "Escape" && onLeave()}
        ref={edits.input}
        onSelectionChange={(selection) => {
          edits.onSelectionChange(selection);
          onCaret?.();
        }}
        style={{
          width: "100%",
          height,
          fontSize: size,
          padding: 0,
        }}
      />
      {edits.menu}
    </View>
  );
}
