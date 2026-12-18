/**
 * One picture on the whole of a TV's screen (docs/tv/design.md, "Apps"; decisions.md D1720): black, the picture
 * fitted, and nothing else but a line at its foot that comes on arrival and at a press, and goes. The next picture is
 * drawn unseen under it, so stepping to it shows it at once; one picture turns into the next over `MOTION.long`
 * (the host cuts under Reduce Motion). As on a page nothing has the host's focus: it hears every key.
 */

import { Image, Text, useHideWindowControls, useHostProtocol, View } from "@mirinjs/metal";
import { type ReactNode, useEffect, useState } from "react";
import { Appearance, loginColors, MOTION, TRUE_BLACK, useTextSize, useType, WEIGHT } from "../theme/index.ts";
import { tvKeyOf } from "./lib/key-of.ts";
import { TV_TEXT_SIZE, tvPoint } from "./lib/measures.ts";
import { type Slots, slotsFor, slotsSettled } from "./lib/slots.ts";
import { TvPoints, useTv } from "./lib/unit.tsx";
import type { TvPictureProps } from "./media-types.ts";

const COLORS = loginColors("dark");

export function TvPicture(props: TvPictureProps): ReactNode {
  useHideWindowControls(true);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const textSize = Math.min(TV_TEXT_SIZE.most, Math.max(TV_TEXT_SIZE.least, useTextSize()));
  return (
    <Appearance dark>
      <View
        testID="tv-picture"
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

/** The two pictures held: the one that shows, and under it the one to come. */
function useSlots(source: string | null, ahead: string | null): Slots {
  const [slots, setSlots] = useState<Slots>({ a: source, b: ahead, front: "a" });
  useEffect(() => {
    const next = slotsFor(slots, source, ahead);
    if (next === slots) return;
    // The one that left is still fading: it keeps its picture until it is gone.
    if (!slotsSettled(slots, source)) return setSlots(next);
    const later = setTimeout(() => setSlots((now) => slotsFor(now, source, ahead)), MOTION.long);
    return () => clearTimeout(later);
  }, [slots, source, ahead]);
  return slots;
}

function Shown({ source, ahead = null, line, lineShown, note, size }: TvPictureProps & { size: { width: number; height: number } }): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const slots = useSlots(source, ahead);
  const eases = useHostProtocol()?.motion === true;
  const layer = (which: "a" | "b"): ReactNode => {
    const file = slots[which];
    return (
      <View
        testID={`tv-picture-${which}`}
        style={{ position: "absolute", left: 0, top: 0, opacity: slots.front === which ? 1 : 0, ...(eases ? { transitionMs: MOTION.long } : {}) }}
      >
        {file === null ? null : <Image source={file} resizeMode="contain" style={{ width: size.width, height: size.height }} />}
      </View>
    );
  };
  const words = { fontSize: type.body.size, lineHeight: type.body.line };
  return (
    <View style={{ flex: 1 }}>
      {layer("a")}
      {layer("b")}
      {note ? (
        <View testID="tv-picture-note" style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: type.title.size, lineHeight: type.title.line, color: COLORS.muted }}>{note}</Text>
        </View>
      ) : null}
      <View
        testID="tv-picture-line"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          paddingHorizontal: tv.safe.x,
          paddingTop: space.page,
          paddingBottom: tv.safe.y,
          flexDirection: "row",
          alignItems: "flex-end",
          gap: space.page,
          backgroundColor: COLORS.ground,
          opacity: lineShown ? 1 : 0,
          ...(eases ? { transitionMs: MOTION.base } : {}),
        }}
      >
        <View style={{ flex: 1, minWidth: 0, flexDirection: "column" }}>
          <Text numberOfLines={1} style={{ ...words, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>
            {line.name}
          </Text>
          <Text numberOfLines={1} style={{ ...words, color: COLORS.muted }}>
            {line.about === "" ? line.hint : `${line.about}  ·  ${line.hint}`}
          </Text>
        </View>
        <Text style={{ ...words, color: COLORS.muted }}>{line.count}</Text>
      </View>
    </View>
  );
}
