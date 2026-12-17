/** What has been typed: dots for a password, the words otherwise. It shows; the keys beside it, or real ones, write. */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { type LoginColors, pill, SPACE, useIncreaseContrast, useType } from "../../theme/index.ts";
import { TV } from "./measures.ts";

/** As many dots as the field has room for; a longer password fills it. */
const DOTS = Math.floor((TV.signing.width - SPACE.page * 2 + SPACE.s) / (TV.signing.dot + SPACE.s));

export interface TvFieldProps {
  value: string;
  placeholder: string;
  secure: boolean;
  wrong: boolean;
  colors: LoginColors;
}

export function TvField({ value, placeholder, secure, wrong, colors }: TvFieldProps): ReactNode {
  const type = useType();
  const { width, field, dot } = TV.signing;
  const typed = [...value].length;
  const edge = useIncreaseContrast() ? colors.muted : colors.edge;
  return (
    <View
      testID="tv-field"
      accessibilityRole="text"
      accessibilityLabel={secure ? `${placeholder}, ${typed} typed` : value || placeholder}
      style={{
        width,
        height: field,
        paddingHorizontal: SPACE.page,
        borderRadius: pill(field),
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.s,
        overflow: "hidden",
        backgroundColor: colors.field,
        borderWidth: 1,
        borderColor: wrong ? colors.wrong : edge,
      }}
    >
      {secure && typed > 0 ? (
        Array.from({ length: Math.min(typed, DOTS) }, (_, index) => (
          <View key={index} testID="tv-dot" style={{ width: dot, height: dot, borderRadius: pill(dot), backgroundColor: colors.ink }} />
        ))
      ) : (
        <Text numberOfLines={1} style={{ fontSize: type.heading.size, color: typed > 0 ? colors.ink : colors.muted }}>
          {typed > 0 ? value : placeholder}
        </Text>
      )}
    </View>
  );
}
