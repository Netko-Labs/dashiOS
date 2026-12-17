/** The apps on the home: their icons in a row, the name under each, a dot under one that runs, Close in its place while the ring is there. */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { CLEAR, type LoginColors, pill, RADIUS, useType, WEIGHT } from "../../theme/index.ts";
import type { TvApp } from "../types.ts";
import { SHOWN } from "./measures.ts";
import { Ring } from "./ring.tsx";
import { useTv } from "./unit.tsx";

export interface AppsProps {
  apps: readonly TvApp[];
  /** The first that shows. */
  first: number;
  /** The one with the ring. */
  at: number | null;
  /** The one whose Close has the ring. */
  closing: number | null;
  colors: LoginColors;
  onPress: (index: number) => void;
  onClose: (index: number) => void;
}

export function Apps({ apps, first, at, closing, colors, onPress, onClose }: AppsProps): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const { icon, pitch } = tv.app;
  return (
    <View testID="tv-apps" style={{ flexDirection: "row" }}>
      {apps.slice(first, first + SHOWN.apps).map((app, offset) => {
        const index = first + offset;
        const lit = at === index;
        return (
          <View
            key={app.id}
            testID={`tv-app-${app.id}`}
            onPress={() => onPress(index)}
            accessibilityRole="button"
            accessibilityLabel={app.running ? `${app.name}, open` : app.name}
            accessibilityState={{ selected: lit }}
            style={{ width: pitch, flexDirection: "column", alignItems: "center", gap: space.s }}
          >
            <View>
              {app.icon(icon)}
              {lit ? <Ring radius={(icon / TILE) * RADIUS.icon} colors={colors} /> : null}
            </View>
            <View style={{ maxWidth: pitch - space.s }}>
              <Text
                numberOfLines={1}
                style={{
                  fontSize: type.body.size,
                  lineHeight: type.body.line,
                  fontWeight: lit ? WEIGHT.semibold : WEIGHT.regular,
                  color: lit ? colors.ink : colors.muted,
                }}
              >
                {app.name}
              </Text>
            </View>
            <Under app={app} ringed={lit || closing === index} closing={closing === index} colors={colors} onClose={() => onClose(index)} />
          </View>
        );
      })}
    </View>
  );
}

/** Under an app's name: a dot while it runs, and Close while the ring is on it. The row's height never changes. */
function Under({
  app,
  ringed,
  closing,
  colors,
  onClose,
}: {
  app: TvApp;
  ringed: boolean;
  closing: boolean;
  colors: LoginColors;
  onClose: () => void;
}): ReactNode {
  const type = useType();
  const { tv, space, tall } = useTv();
  const { dot } = tv.app;
  const height = tall(tv.app.close);
  const words = { fontSize: type.body.size, lineHeight: type.body.line };
  if (app.opening) {
    return (
      <View testID={`tv-opening-${app.id}`} style={{ height, justifyContent: "center" }}>
        <Text style={{ ...words, color: colors.muted }}>Opening…</Text>
      </View>
    );
  }
  const closes = app.running && ringed;
  return (
    <View style={{ height, alignItems: "center", justifyContent: closes ? "center" : "flex-start" }}>
      {closes ? (
        <View
          testID={`tv-close-${app.id}`}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={`Close ${app.name}`}
          accessibilityState={{ selected: closing }}
          style={{
            height,
            paddingHorizontal: space.inset,
            borderRadius: pill(height),
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.button,
          }}
        >
          <Text style={{ ...words, color: colors.ink }}>Close</Text>
          {closing ? <Ring radius={pill(height)} colors={colors} /> : null}
        </View>
      ) : (
        <View style={{ width: dot, height: dot, borderRadius: pill(dot), backgroundColor: app.running ? colors.ink : CLEAR }} />
      )}
    </View>
  );
}

/** The side RADIUS.icon is for. */
const TILE = 44;
