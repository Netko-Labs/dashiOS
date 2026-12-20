/**
 * The one-line field (UI-9): 28 tall at radius 7 on `surface.field`, its
 * words 13 (12.5 in the panel look), a 1 px edge that reads 3:1 which
 * Metal turns into the focus ring's purple while the field has the keyboard,
 * and ume while what it holds is wrong (PA-6). A leading glyph sits over its
 * start, its text clear of it; a line under it says what the field needs, or
 * what is wrong, in ume. Secure for a password. Disabled, it shows its value
 * dimmed and takes no keys. Named for screen readers by `label`, else its
 * placeholder. A right click opens its editing menu (field-menu.tsx).
 */

import { Svg, Text, TextInput, View, type ViewStyle } from "@mirinjs/metal";
import type { ReactNode } from "react";
import type { Look } from "./button-measures.ts";
import { useFieldMenu } from "./field-menu.tsx";
import { OPACITY, RADIUS, SPACE, useColors, useSurface, useTextScale } from "./theme/index.ts";

/** The field's measures (design.html "Text field"). */
export const TEXT_FIELD = { height: 28, padding: SPACE.s, glyph: 15, glyphInset: SPACE.m, glyphGap: SPACE.s, lineGap: SPACE.xs } as const;

export interface TextFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  testID: string;
  placeholder?: string;
  /** What a screen reader calls it, when the placeholder doesn't ("Name"). */
  label?: string;
  /** Pixels; fills the row by default. */
  width?: number;
  autoFocus?: boolean;
  secure?: boolean;
  onSubmit?: (text: string) => void;
  /** Return moves to the next field (a form's line) instead of submitting. */
  focusNextOnSubmit?: boolean;
  onKeyPress?: (key: "Escape" | "ArrowUp" | "ArrowDown") => void;
  /** A glyph over the field's start (a person, a link). */
  glyph?: string;
  /** One line under the field: what it needs, or, with `invalid`, what is wrong. */
  message?: string;
  /** What it holds is wrong: the edge and the line under it are ume. */
  invalid?: boolean;
  disabled?: boolean;
  look?: Look;
}

export function TextField({
  value,
  onChangeText,
  testID,
  placeholder,
  label,
  width,
  autoFocus,
  secure,
  onSubmit,
  focusNextOnSubmit,
  onKeyPress,
  glyph,
  message,
  invalid,
  disabled,
  look = "window",
}: TextFieldProps) {
  const colors = useColors();
  const surface = useSurface();
  const m = TEXT_FIELD;
  const { type, at } = useTextScale(); // Text size reaches the field (TY-3): its words and its height grow together.
  const size = look === "panel" ? type.panel.body.size : type.body.size;
  const fieldHeight = at(m.height);
  const edge = invalid ? colors.error : colors.controlEdge;
  const lead = glyph === undefined ? m.padding : m.glyphInset + m.glyph + m.glyphGap;
  const plain = glyph === undefined && (message === undefined || message === "") && !disabled;
  const sizing = plain && width !== undefined ? { width } : { flex: 1 };
  const edits = useFieldMenu(testID, secure === true);
  const box = { height: fieldHeight, borderRadius: RADIUS.control, backgroundColor: surface.field } as const;
  const field = disabled ? (
    <ShownValue testID={testID} value={value} placeholder={placeholder} label={label} secure={secure} box={box} lead={lead} size={size} edge={edge} />
  ) : (
    <TextInput
      ref={edits.input}
      testID={testID}
      value={value}
      placeholder={placeholder}
      accessibilityLabel={label ?? placeholder}
      autoFocus={autoFocus}
      secureTextEntry={secure}
      onChangeText={onChangeText}
      onSubmitEditing={onSubmit}
      focusNextOnSubmit={focusNextOnSubmit === true}
      onKeyPress={onKeyPress}
      onSelectionChange={edits.onSelectionChange}
      style={{
        ...box,
        ...sizing,
        padding: m.padding,
        ...(glyph === undefined ? {} : { paddingLeft: lead }),
        fontSize: size,
        color: colors.text,
        placeholderColor: colors.textDisabled,
        borderColor: edge,
        focusBorderColor: invalid ? colors.error : colors.focusRing,
      }}
    />
  );
  // The field's row, which takes its right click: its editing menu, and the glyph over its start.
  const area = (style: ViewStyle, over?: ReactNode) => (
    <View
      testID={`${testID}:area`}
      style={{ ...style, height: fieldHeight, flexDirection: "row" }}
      {...(disabled ? {} : { onContextMenu: edits.onContextMenu })}
    >
      {field}
      {edits.menu}
      {over}
    </View>
  );
  // A plain field is the field alone, sized as its row asks: nothing hangs beside it but its menu.
  if (plain) return area(sizing);
  return (
    <Framed testID={testID} width={width} disabled={disabled} message={message} invalid={invalid}>
      {area({ position: "relative" }, glyph !== undefined && <FieldGlyph glyph={glyph} />)}
    </Framed>
  );
}

/** A field with what hangs on it: dimmed when disabled, and the line under it. */
function Framed({
  testID,
  width,
  disabled,
  message,
  invalid,
  children,
}: Pick<TextFieldProps, "testID" | "width" | "disabled" | "message" | "invalid"> & { children: ReactNode }) {
  const colors = useColors();
  const { type } = useTextScale();
  return (
    <View
      testID={`${testID}:frame`}
      style={{
        ...(width !== undefined ? { width } : { flex: 1 }),
        flexDirection: "column",
        gap: TEXT_FIELD.lineGap,
        ...(disabled ? { opacity: OPACITY.disabled } : {}),
      }}
    >
      {children}
      {message !== undefined && message !== "" && (
        <View testID={`${testID}:message`}>
          <Text style={{ fontSize: type.caption.size, lineHeight: type.caption.line, color: invalid ? colors.error : colors.textMuted }}>{message}</Text>
        </View>
      )}
    </View>
  );
}

/** The glyph over a field's start, muted. */
function FieldGlyph({ glyph }: { glyph: string }) {
  const colors = useColors();
  return (
    <View style={{ position: "absolute", left: TEXT_FIELD.glyphInset, top: 0, bottom: 0, justifyContent: "center" }}>
      <Svg markup={glyph} size={TEXT_FIELD.glyph} color={colors.textMuted} />
    </View>
  );
}

/** A disabled field: its value shown, taking no keys. */
function ShownValue({
  testID,
  value,
  placeholder,
  label,
  secure,
  box,
  lead,
  size,
  edge,
}: {
  testID: string;
  value: string;
  placeholder?: string;
  label?: string;
  secure?: boolean;
  box: { height: number; borderRadius: number; backgroundColor: string };
  lead: number;
  size: number;
  edge: string;
}) {
  const colors = useColors();
  return (
    <View
      testID={testID}
      accessibilityLabel={label ?? placeholder}
      accessibilityState={{ disabled: true }}
      style={{ ...box, flex: 1, justifyContent: "center", paddingLeft: lead, paddingRight: TEXT_FIELD.padding, borderWidth: 1, borderColor: edge }}
    >
      <Text numberOfLines={1} style={{ fontSize: size, color: value === "" ? colors.textDisabled : colors.text }}>
        {value === "" ? (placeholder ?? "") : secure ? "•".repeat(value.length) : value}
      </Text>
    </View>
  );
}
