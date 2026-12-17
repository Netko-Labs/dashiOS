/** A PIN's keys on a TV: round, big, and chosen with a ring (pin-grid.ts). */

import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { CHECK } from "../../glyphs.ts";
import { type LoginColors, pill, useType, WEIGHT } from "../../theme/index.ts";
import { PIN_ROWS, type PinKey } from "./pin-grid.ts";
import { Ring } from "./ring.tsx";
import { useTv } from "./unit.tsx";

export interface PinKeysProps {
  at: PinKey;
  /** There are digits enough for the last key to do something: it lights up. */
  ready: boolean;
  /** The way to the password shows. */
  password: boolean;
  /** What the last key does ("Sign In"), for a screen reader. */
  submit: string;
  colors: LoginColors;
  onPress: (key: PinKey) => void;
}

export function PinKeys({ at, ready, password, submit, colors, onPress }: PinKeysProps): ReactNode {
  const { tv, space, tall } = useTv();
  const type = useType();
  const { key: size, gap } = tv.pad;
  const row = tall(tv.system.height);
  return (
    <View testID="tv-pin" style={{ flexDirection: "column", alignItems: "center", gap: space.page }}>
      <View style={{ flexDirection: "column", gap }}>
        {PIN_ROWS.map((keys) => (
          <View key={keys[0]} style={{ flexDirection: "row", gap }}>
            {keys.map((key) => (
              <View
                key={key}
                testID={`tv-pin-${key}`}
                onPress={() => onPress(key)}
                accessibilityRole="button"
                accessibilityLabel={key === "submit" ? submit : key === "erase" ? "Erase" : key}
                accessibilityState={{ selected: at === key, disabled: key === "submit" && !ready }}
                style={{
                  width: size,
                  height: size,
                  borderRadius: pill(size),
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: key === "submit" && ready ? colors.ink : colors.button,
                }}
              >
                <Face of={key} ready={ready} colors={colors} />
                {at === key ? <Ring radius={pill(size)} colors={colors} /> : null}
              </View>
            ))}
          </View>
        ))}
      </View>
      {password ? (
        <View
          testID="tv-pin-password"
          onPress={() => onPress("password")}
          accessibilityRole="button"
          accessibilityLabel="Use password"
          accessibilityState={{ selected: at === "password" }}
          style={{ height: row, paddingHorizontal: space.page, borderRadius: pill(row), justifyContent: "center", backgroundColor: colors.button }}
        >
          <Text style={{ fontSize: type.body.size, fontWeight: WEIGHT.semibold, color: colors.ink }}>Use password</Text>
          {at === "password" ? <Ring radius={pill(row)} colors={colors} /> : null}
        </View>
      ) : null}
    </View>
  );
}

function Face({ of, ready, colors }: { of: PinKey; ready: boolean; colors: LoginColors }): ReactNode {
  const type = useType();
  const { tv } = useTv();
  if (of === "submit") return <Svg markup={CHECK} size={tv.tile.glyph} color={ready ? colors.onInk : colors.muted} />;
  if (of === "erase") return <Text style={{ fontSize: type.body.size, color: colors.ink }}>Erase</Text>;
  return <Text style={{ fontSize: type.title.size, lineHeight: type.title.line, fontWeight: WEIGHT.semibold, color: colors.ink }}>{of}</Text>;
}
