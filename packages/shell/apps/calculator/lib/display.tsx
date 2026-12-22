/**
 * The Calculator's display: the expression line (a field the keyboard types
 * into, sized to fit), the word under it (the result, a notice or an error),
 * and the right-click menu. The display is also where the window is grabbed,
 * under the window controls (`titleInset`).
 */

import { EditableText, type EditableTextStyle, SPACE, useColors, useTextScale, useTextSize } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import type { Dispatch } from "react";
import { type copyNumber, fitFontSize } from "./format.ts";
import { displayAt, GAP, lineRange } from "./layout.ts";
import type { Line } from "./line.ts";
import type { NumberLocale } from "./locale.ts";
import type { CalcAction } from "./state.ts";
import type { MenuAt } from "./tape.tsx";
import type { ResultWords } from "./words.ts";

/** The line's height for its type: a quarter over its size. */
const LINE_LEADING = 1.25;

export interface CalculatorDisplayProps {
  line: Line;
  /** Bumped by the state on every change the field must show (its `valueRevision`). */
  revision: number;
  /** Remounts the field to give it the keyboard after a menu. */
  fieldKey: number;
  locale: NumberLocale;
  dispatch: Dispatch<CalcAction>;
  /** The words under the line, as resultWords shaped them. */
  words: ResultWords;
  /** The line's room: the column less the keys' inset each side. */
  room: number;
  /** The keys' inset: the display's side padding, so the line ends where the keys do. */
  keysInset: number;
  /** The title bar's height: the display's top padding, under the window controls. */
  titleInset: number;
  resultValue: Parameters<typeof copyNumber>[0] | null;
  canWrite: boolean;
  copyResult(): void;
  paste(): void;
  onMenu(menu: MenuAt): void;
}

/** The line's look: all the room, the text at its right edge, so it ends where the result and the keys do, and a long line scrolls to the caret. */
function lineStyle(fontSize: number, colors: ReturnType<typeof useColors>): EditableTextStyle {
  return {
    width: "100%",
    textAlign: "right",
    height: Math.round(fontSize * LINE_LEADING),
    fontSize,
    padding: 0,
    color: colors.text,
    placeholderColor: colors.text,
  };
}

/** The words under the line, on their one row: smaller when they are long, never cut. */
function Words({ words, room }: { words: ResultWords; room: number }) {
  const colors = useColors();
  // The words under the line: 17 px, down to 11 when they need the room, on their one 22 row, at the text size (D1253).
  const { type } = useTextScale();
  const line = type.field.line;
  const fontSize = fitFontSize(words.text, room, type.field.size, type.caption.size);
  return (
    <View
      testID="result"
      accessibilityLiveRegion="polite"
      accessibilityLabel={words.text}
      style={{ height: line, flexDirection: "row", justifyContent: "flex-end" }}
    >
      <Text numberOfLines={1} style={{ fontSize, lineHeight: line, color: words.tone === "error" ? colors.error : colors.textMuted, textAlign: "right" }}>
        {words.text}
      </Text>
    </View>
  );
}

export function CalculatorDisplay({
  line,
  revision,
  fieldKey,
  locale,
  dispatch,
  words,
  room,
  keysInset,
  titleInset,
  resultValue,
  canWrite,
  copyResult,
  paste,
  onMenu,
}: CalculatorDisplayProps) {
  const colors = useColors();
  // The line's range and the display's band grow with the text size (TY-3, D1253).
  const textSize = useTextSize();
  const range = lineRange(textSize);
  const fontSize = fitFontSize(line.text || "0", room, range.largest, range.smallest);
  return (
    <View
      testID="display"
      dragRegion
      onContextMenu={(point) =>
        onMenu({
          x: point.x,
          y: point.y,
          items: [
            { label: "Copy Result", keys: "⇧❖C", disabled: resultValue === null || !canWrite, onPress: copyResult },
            { label: "Paste", keys: "❖V", onPress: paste },
          ],
        })
      }
      style={{
        flex: 1,
        minHeight: displayAt(textSize),
        flexDirection: "column",
        justifyContent: "flex-end",
        alignItems: "flex-end",
        gap: SPACE.xxs,
        paddingLeft: keysInset,
        paddingRight: keysInset,
        paddingTop: titleInset,
        paddingBottom: GAP,
      }}
    >
      <EditableText
        key={fieldKey}
        testID="line"
        value={line.text}
        valueRevision={revision}
        // The line's caret, at its end too: a field that typed meanwhile keeps its own (the host drops a caret made in a text it no longer holds, D144).
        selection={line.selection}
        placeholder="0"
        autoFocus
        accessibilityLabel="Sum"
        onChangeText={(text) => dispatch({ type: "field", text, locale })}
        onSelectionChange={(selection) => dispatch({ type: "select", selection })}
        onSubmitEditing={() => dispatch({ type: "equals", locale })}
        onKeyPress={(key) => dispatch(key === "Escape" ? { type: "clear" } : { type: "recall", step: key === "ArrowUp" ? 1 : -1, locale })}
        style={lineStyle(fontSize, colors)}
      />
      <Words words={words} room={room} />
    </View>
  );
}
