/**
 * A film on the whole of a TV's screen (docs/tv/design.md, "Apps"; decisions.md D1722): black, the film's frames in
 * the middle as another process makes them (an `Embed`, docs/play.md), and nothing else but a line at its foot that
 * comes at a press and goes: its name, how it stands, how far it is. Over its right a short list may stand, to choose
 * subtitles and sound from. As on a page nothing has the host's focus, the embed least of all: this hears every key.
 */

import { Embed, Text, useHideWindowControls, useHostProtocol, View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { PROGRESS_BAR, ProgressBar } from "../progress.tsx";
import { Appearance, CLEAR, loginColors, MOTION, OPACITY, TRUE_BLACK, useTextSize, useType, WEIGHT } from "../theme/index.ts";
import { tvKeyOf } from "./lib/key-of.ts";
import { TV_TEXT_SIZE, tvPoint } from "./lib/measures.ts";
import { Ring } from "./lib/ring.tsx";
import { TvPoints, useTv } from "./lib/unit.tsx";
import type { TvFilmMenu, TvFilmProps } from "./media-types.ts";

const COLORS = loginColors("dark");

export function TvFilm(props: TvFilmProps): ReactNode {
  useHideWindowControls(true);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const textSize = Math.min(TV_TEXT_SIZE.most, Math.max(TV_TEXT_SIZE.least, useTextSize()));
  return (
    <Appearance dark>
      <View
        testID="tv-film"
        onLayout={({ width, height }) => setSize((now) => (now?.width === width && now.height === height ? now : { width, height }))}
        onWindowKeyDown={(key) => props.onKey(tvKeyOf(key))}
        style={{ flex: 1, backgroundColor: TRUE_BLACK.ground }}
      >
        {size ? (
          <TvPoints unit={tvPoint(size)} textSize={textSize}>
            <Shown {...props} size={size} />
          </TvPoints>
        ) : null}
      </View>
    </Appearance>
  );
}

function Shown({ socket, line, lineShown, menu, note, size }: TvFilmProps & { size: { width: number; height: number } }): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const eases = useHostProtocol()?.motion === true;
  const words = { fontSize: type.body.size, lineHeight: type.body.line };
  return (
    <View style={{ flex: 1 }}>
      {socket === null ? null : (
        <View testID="tv-film-frames" style={{ position: "absolute", left: 0, top: 0 }}>
          <Embed socket={socket} style={{ width: size.width, height: size.height }} />
        </View>
      )}
      {note ? (
        <View
          testID="tv-film-note"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            paddingHorizontal: tv.safe.x,
            alignItems: "center",
            justifyContent: "center",
            gap: space.inset,
          }}
        >
          <Text style={{ fontSize: type.title.size, lineHeight: type.title.line, color: COLORS.ink, textAlign: "center" }}>{note}</Text>
          <Text style={{ ...words, color: COLORS.muted, textAlign: "center" }}>{line.hint}</Text>
        </View>
      ) : null}
      {menu ? <Menu menu={menu} /> : null}
      <View
        testID="tv-film-line"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          paddingHorizontal: tv.safe.x,
          paddingTop: space.page,
          paddingBottom: tv.safe.y,
          flexDirection: "column",
          gap: space.inset,
          opacity: lineShown ? 1 : 0,
          ...(eases ? { transitionMs: MOTION.base } : {}),
        }}
      >
        <Shade />
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.page }}>
          <View style={{ flex: 1, minWidth: 0, flexDirection: "column" }}>
            <Text numberOfLines={1} style={{ ...words, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>
              {line.name}
            </Text>
            <Text numberOfLines={1} style={{ ...words, color: COLORS.muted }}>
              {line.about === "" ? line.hint : `${line.about}  ·  ${line.hint}`}
            </Text>
          </View>
          <Text style={{ ...words, color: COLORS.muted }}>{line.times}</Text>
        </View>
        {/* The bar fills its row; the row is there with no bar, so the line never changes its height. */}
        <View style={{ height: PROGRESS_BAR.small, flexDirection: "row" }}>
          {line.progress === undefined ? null : <ProgressBar testID="tv-film-progress" value={line.progress} size="small" label={line.times} />}
        </View>
      </View>
    </View>
  );
}

/**
 * What the words over a film stand on: black, with a little of the film through it. A film is any picture, a white
 * one too, so the wallpaper's veil (`ground`) is too thin here.
 */
function Shade({ radius = 0 }: { radius?: number }): ReactNode {
  return (
    <View
      style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, borderRadius: radius, backgroundColor: TRUE_BLACK.ground, opacity: OPACITY.strong }}
    />
  );
}

/** The list over the film's right: a heading where a group starts, the ring on one row, a mark before the one in use. */
function Menu({ menu }: { menu: TvFilmMenu }): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const { pad, radius } = tv.list;
  const words = { fontSize: type.body.size, lineHeight: type.body.line };
  return (
    <View
      testID="tv-film-menu"
      style={{
        position: "absolute",
        right: tv.safe.x,
        top: tv.safe.y,
        width: tv.film.menu,
        padding: space.inset,
        borderRadius: tv.tile.radius,
        flexDirection: "column",
        gap: tv.list.gap,
      }}
    >
      <Shade radius={tv.tile.radius} />
      {menu.rows.map((row, index) => (
        <View key={row.id} style={{ flexDirection: "column", gap: tv.list.gap }}>
          {row.heading === undefined ? null : (
            <View style={{ paddingHorizontal: pad + pad }}>
              <Text numberOfLines={1} style={{ ...words, color: COLORS.muted }}>
                {row.heading}
              </Text>
            </View>
          )}
          <View
            testID={`tv-film-row-${row.id}`}
            accessibilityRole="button"
            accessibilityLabel={row.name}
            accessibilityState={{ selected: index === menu.at, checked: row.chosen === true }}
            style={{
              paddingVertical: pad,
              paddingHorizontal: pad + pad,
              borderRadius: radius,
              flexDirection: "row",
              alignItems: "center",
              gap: pad + pad,
              backgroundColor: index === menu.at ? COLORS.button : CLEAR,
            }}
          >
            <View style={{ width: tv.film.mark, height: tv.film.mark, borderRadius: tv.film.mark, backgroundColor: row.chosen ? COLORS.ink : CLEAR }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ ...words, fontWeight: index === menu.at ? WEIGHT.semibold : WEIGHT.regular, color: COLORS.ink }}>
                {row.name}
              </Text>
            </View>
            {index === menu.at ? <Ring radius={radius} colors={COLORS} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}
