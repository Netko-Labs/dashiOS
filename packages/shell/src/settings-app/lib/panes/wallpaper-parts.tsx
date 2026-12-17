/**
 * Settings › Wallpaper's pieces (design.html WP-3, `desktop-settings-wallpaper-*`): the hero (the wallpaper in use,
 * its name and what it does, Show in Files), the tiles (Dashi's, each its Light look beside its Dark one, then the
 * person's photos and videos), and "Add a photo…", a dashed tile. Each tile is the kit's PictureChoice, ringed in the
 * accent when chosen (CO-9), its name and a note under it.
 */

import { PictureChoice, RADIUS, SPACE, TYPE, WEIGHT } from "@dashi/ui";
import { Image, Svg, Text, View } from "@mirinjs/metal";
import { type ReactNode, useMemo } from "react";
import { Button, useSurface } from "../../../shared/cards/index.ts";
import type { WallpaperTile as Tile } from "../../../wallpaper/tiles.ts";
import { wallpaperTiles } from "../../../wallpaper/tiles.ts";
import { useColors } from "../../colors.ts";
import { Hero } from "../../ui.tsx";

/** A tile's picture, 150 × 94, 14 apart (WP-3). */
export const TILE = { width: 150, height: 94, gap: SPACE.button } as const;
/** The hero's picture, 200 × 125. */
const HERO_PICTURE = { width: 200, height: 125 } as const;
/** "Add a photo…"'s outline: 1.5 dashed, and its plus. */
const ADD = { stroke: 1.5, dash: "4 3", plus: 20 } as const;

/**
 * What Wallpaper says when the desktop's file chooser doesn't answer (SE-A30): never a typed path; the one thing to
 * do.
 */
export const NO_CHOOSER = "The file chooser isn't running. Log out and in again to start it, then try again.";

/** A play mark, for a video that has no picture of its own. */
function PlayMark() {
  const colors = useColors();
  return <Text style={{ fontSize: TYPE.title.size, color: colors.textMuted }}>▶</Text>;
}

/** A picture: the file, or the play mark; a hairline round it, so a Dark look keeps its edge on a dark card. */
function Picture({ image, width, height, radius }: { image: string | null; width: number; height: number; radius: number }) {
  const surface = useSurface();
  const colors = useColors();
  return (
    <View
      style={{
        width,
        height,
        borderRadius: radius,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: surface.field,
        borderWidth: 1,
        borderColor: colors.separator,
      }}
    >
      {image !== null ? <Image source={image} resizeMode="cover" style={{ width, height, borderRadius: radius }} /> : <PlayMark />}
    </View>
  );
}

/** A wallpaper to pick: its picture, its name and its note under it, ringed when chosen. */
export function WallpaperTile({ tile, selected, onPress }: { tile: Tile; selected: boolean; onPress: () => void }) {
  return (
    <PictureChoice
      testID={`wallpaper:${tile.ref}`}
      label={tile.title}
      caption={tile.title}
      note={tile.note}
      align="start"
      chosen={selected}
      radius={RADIUS.card}
      width={TILE.width + 2 * SPACE.s}
      onPress={onPress}
    >
      <Picture image={tile.image} width={TILE.width} height={TILE.height} radius={RADIUS.card} />
    </PictureChoice>
  );
}

/** The dashed outline and the plus, drawn in black and tinted where they are used. */
const addMarkup = (): string => {
  const inset = ADD.stroke / 2;
  const cx = TILE.width / 2;
  const cy = TILE.height / 2;
  const half = ADD.plus / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE.width}" height="${TILE.height}" viewBox="0 0 ${TILE.width} ${TILE.height}">
<rect x="${inset}" y="${inset}" width="${TILE.width - ADD.stroke}" height="${TILE.height - ADD.stroke}" rx="${RADIUS.card}" fill="none" stroke="#000" stroke-width="${ADD.stroke}" stroke-dasharray="${ADD.dash}"/>
<path d="M${cx} ${cy - half}V${cy + half}M${cx - half} ${cy}H${cx + half}" fill="none" stroke="#000" stroke-width="${ADD.stroke}" stroke-linecap="round"/></svg>`;
};

/** "Add a photo…": a photo or a video from Files (or Preview's Set as Wallpaper), a dashed tile. */
export function AddTile({ onPress }: { onPress: () => void }) {
  const colors = useColors();
  return (
    <PictureChoice
      testID="wallpaper-add"
      label="Add a photo…"
      caption="Add a photo…"
      note="From Files or Preview"
      align="start"
      chosen={false}
      radius={RADIUS.card}
      width={TILE.width + 2 * SPACE.s}
      onPress={onPress}
    >
      <Svg markup={addMarkup()} width={TILE.width} height={TILE.height} color={colors.textMuted} />
    </PictureChoice>
  );
}

/** Wallpapers as one Tab stop, entered at the chosen tile; the arrows move between tiles, Space or Return picks one (KB-1). */
export function TileGrid({ children }: { children: ReactNode }) {
  return (
    <View focusGroup accessibilityRole="listbox" testID="wallpaper-grid" style={{ flexShrink: 0, flexDirection: "row", flexWrap: "wrap", gap: TILE.gap }}>
      {children}
    </View>
  );
}

/** The tiles, looked up when the lists change, not on every draw (a look at the disk for each photo and video). */
export function useWallpaperTiles(photos: readonly string[], videos: readonly string[], exists?: (path: string) => boolean): Tile[] {
  const key = [...photos, "\0", ...videos].join("\n");
  // biome-ignore lint/correctness/useExhaustiveDependencies: the lists are the key; `exists` is read when they change
  return useMemo(() => wallpaperTiles(photos, videos, exists), [key]);
}

/** The wallpaper in use: its picture in the look showing now, its name, what it does, and Show in Files. */
export function WallpaperHero({ image, title, line, onShow }: { image: string | null; title: string; line: string; onShow: () => void }) {
  const colors = useColors();
  return (
    <Hero testID="wallpaper-hero" padding={SPACE.inset}>
      <Picture image={image} width={HERO_PICTURE.width} height={HERO_PICTURE.height} radius={RADIUS.sheet} />
      <View style={{ flex: 1, flexDirection: "column", justifyContent: "center", alignItems: "flex-start", gap: SPACE.xs }}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.heading.size, fontWeight: WEIGHT.semibold, color: colors.text }}>
          {title}
        </Text>
        <Text style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>{line}</Text>
        <View style={{ marginTop: SPACE.xs }}>
          <Button testID="wallpaper-show" label="Show in Files" onPress={onShow} />
        </View>
      </View>
    </Hero>
  );
}
