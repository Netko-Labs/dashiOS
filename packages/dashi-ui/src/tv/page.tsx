/**
 * An app's page on a TV (docs/tv/design.md, "Apps"; decisions.md D1716): its title and where you are in it, the time,
 * what the app shows, and a line saying what the remote's buttons do here. It fills the app's window with Dark's
 * ground (a window is not on the wallpaper), in the TV's points and at the person's text size within the TV's limits,
 * as the home is. As on the home nothing has the host's focus: the page hears every key.
 */

import { Text, useHideWindowControls, View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { Appearance, loginColors, TRUE_BLACK, useTextSize, useType, WEIGHT } from "../theme/index.ts";
import { tvKeyOf } from "./lib/key-of.ts";
import { TV_TEXT_SIZE, tvPoint } from "./lib/measures.ts";
import { TvPoints, useTv } from "./lib/unit.tsx";
import type { TvPageProps } from "./types.ts";

const COLORS = loginColors("dark");

export function TvPage(props: TvPageProps): ReactNode {
  // The TV's shell fills the screen with the window: it has no lights to close or zoom it by.
  useHideWindowControls(true);
  // As large as the window turned out to be: the page is the TV's 960 × 540 on it, as the home is on the screen.
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const textSize = Math.min(TV_TEXT_SIZE.most, Math.max(TV_TEXT_SIZE.least, useTextSize()));
  return (
    <Appearance dark>
      <View
        testID="tv-page"
        onLayout={({ width, height }) => setSize((now) => (now?.width === width && now.height === height ? now : { width, height }))}
        onWindowKeyDown={(key) => props.onKey(tvKeyOf(key))}
        style={{ flex: 1, backgroundColor: TRUE_BLACK.ground }}
      >
        {size ? (
          <TvPoints unit={tvPoint(size)} textSize={textSize}>
            <Frame {...props} />
          </TvPoints>
        ) : null}
      </View>
    </Appearance>
  );
}

function Frame({ title, where, time, hint, count, children }: TvPageProps): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const head = { fontSize: type.figure.size, lineHeight: type.figure.line, color: COLORS.ink };
  const line = { fontSize: type.body.size, lineHeight: type.body.line, color: COLORS.muted };
  return (
    <View style={{ flex: 1, paddingVertical: tv.safe.y, flexDirection: "row", alignItems: "stretch", justifyContent: "center" }}>
      <View style={{ width: tv.row, flexDirection: "column", gap: space.xl }}>
        <View testID="tv-page-header" style={{ flexDirection: "row", alignItems: "flex-start", gap: space.page }}>
          <View style={{ flex: 1, flexDirection: "column" }}>
            <Text numberOfLines={1} style={{ ...head, fontWeight: WEIGHT.semibold }}>
              {title}
            </Text>
            <Text numberOfLines={1} style={line}>
              {where}
            </Text>
          </View>
          <Text style={head}>{time}</Text>
        </View>
        <View style={{ flex: 1, minHeight: 0, flexDirection: "column" }}>{children}</View>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.page }}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={line}>
              {hint}
            </Text>
          </View>
          <Text style={line}>{count ?? ""}</Text>
        </View>
      </View>
    </View>
  );
}

/** What a page says in place of what it has none of: an empty folder, nothing found. */
export function TvPageNote({ words }: { words: string }): ReactNode {
  const type = useType();
  return (
    <View testID="tv-page-note" style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: type.title.size, lineHeight: type.title.line, color: COLORS.muted }}>{words}</Text>
    </View>
  );
}
