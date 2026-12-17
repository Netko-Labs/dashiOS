/**
 * Control Center's Now Playing tile (design.html CC-7, decisions.md D765), in the Mochi frames' dress (D1000): a
 * tile `GLASS.nowPlaying.height` tall on the glass's fill, 18 round as every tile, the sleeve a square at a card's
 * corners (the cover, content: never the accent; a well with a note when there is none), the title over the
 * artist and the player in the sub, Pause or Play and Next in the text. A press on the tile opens the player; its
 * two buttons work in place. It is a reading and a remote, never "on".
 */

import { Svg, Text, View } from "@mirinjs/metal";
import { GlyphButton } from "../glyph-button.tsx";
import { Picture } from "../picture.tsx";
import { GLASS, RADIUS, SPACE, TYPE, WEIGHT } from "../theme/index.ts";
import { useControlColors } from "./colors.ts";
import { TILE, tileGround } from "./tiles.tsx";

/** Its measures: the tile's height and the sleeve's square (GLASS.nowPlaying), the note on an empty sleeve. */
export const NOW_PLAYING = { ...GLASS.nowPlaying, note: 18 } as const;

/** What it shows: the track, who and where from, whether it plays, and the cover's file (none: a disc). */
export interface NowPlayingLook {
  testID: string;
  title: string;
  /** "Harbour Lights · Helium": the artist and the player. */
  detail: string;
  playing: boolean;
  progress?: number;
  /** The cover as a local file; null without one. */
  cover: string | null;
}

export interface NowPlayingGlyphs {
  previous?: string;
  play: string;
  pause: string;
  next: string;
  /** The empty sleeve's mark. */
  note: string;
}

export function NowPlayingTile({
  look,
  glyphs,
  onOpen,
  onPlayPause,
  onNext,
  onPrevious,
}: {
  look: NowPlayingLook;
  glyphs: NowPlayingGlyphs;
  onOpen: () => void;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious?: () => void;
}) {
  const colors = useControlColors();
  const sleeve = { width: NOW_PLAYING.sleeve, height: NOW_PLAYING.sleeve, borderRadius: RADIUS.card } as const;
  const empty = (
    <View style={{ ...sleeve, alignItems: "center", justifyContent: "center", backgroundColor: colors.well }}>
      <Svg markup={glyphs.note} size={NOW_PLAYING.note} color={colors.offInk} />
    </View>
  );
  return (
    <View
      testID={look.testID}
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${look.title}, ${look.detail}`}
      style={{
        flex: 1,
        height: NOW_PLAYING.height,
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.gap,
        paddingLeft: SPACE.gap,
        paddingRight: SPACE.s,
        borderRadius: TILE.radius,
        ...tileGround(colors),
      }}
    >
      {look.cover ? <Picture source={look.cover} style={sleeve} fallback={empty} /> : empty}
      <View style={{ flex: 1, flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, lineHeight: TYPE.body.line, fontWeight: WEIGHT.semibold, color: colors.text }}>
          {look.title}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: TYPE.panel.detail.size, lineHeight: TYPE.panel.detail.line, color: colors.muted }}>
          {look.detail}
        </Text>
        {look.progress !== undefined && (
          <View testID="cc-track-progress" style={{ height: SPACE.xxs, marginTop: SPACE.xs, backgroundColor: colors.well, flexDirection: "row" }}>
            <View style={{ flex: look.progress, backgroundColor: colors.on }} />
            <View style={{ flex: 1 - look.progress }} />
          </View>
        )}
      </View>
      {onPrevious && glyphs.previous && (
        <GlyphButton testID={`${look.testID}-previous`} glyph={glyphs.previous} label="Previous" size="regular" onPress={onPrevious} />
      )}
      <GlyphButton
        testID={`${look.testID}-play`}
        glyph={look.playing ? glyphs.pause : glyphs.play}
        label={look.playing ? "Pause" : "Play"}
        size="large"
        filled
        onPress={onPlayPause}
      />
      <GlyphButton testID={`${look.testID}-next`} glyph={glyphs.next} label="Next" size="large" onPress={onNext} />
    </View>
  );
}
