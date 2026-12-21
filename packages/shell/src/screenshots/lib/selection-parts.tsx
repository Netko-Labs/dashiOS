/**
 * What the held selection draws (selector.tsx): the wash outside the area,
 * its edge and handles, the words under it, the window picked in window
 * mode, and the one-time "Screen held" chip. None of it is glass (GL-6): a
 * capture shows what it takes, so outside is a black wash, inside is clear,
 * and words sit on solid chips (frost-objects 26; decisions.md D815).
 */

import { CAPTURE_AREA, RADIUS, SPACE, TYPE } from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import { type Area, HANDLES, handlePoint, washAround } from "./geometry.ts";

/** A handle's square, in points. */
const HANDLE = 8;
/** The picked window's ring, in points. */
const RING = 3;
const PAUSE =
  '<svg viewBox="0 0 16 16"><rect x="4" y="3" width="2.5" height="10" rx="1" fill="none" stroke="#000" stroke-width="1.5"/><rect x="9.5" y="3" width="2.5" height="10" rx="1" fill="none" stroke="#000" stroke-width="1.5"/></svg>';

/** Words by the area on a solid ground. */
export function AreaWords({ words, testID }: { words: string; testID?: string }) {
  return (
    <View
      {...(testID ? { testID } : {})}
      style={{ paddingHorizontal: SPACE.s, paddingVertical: SPACE.xxs, borderRadius: RADIUS.check, backgroundColor: CAPTURE_AREA.labelGround }}
    >
      <Text style={{ fontSize: TYPE.secondary.size, color: CAPTURE_AREA.labelInk, fontVariant: ["tabular-nums"] }}>{words}</Text>
    </View>
  );
}

/** The wash's bands round `area` (the whole screen with none). */
export function Wash({ area }: { area: Area | null }) {
  if (!area)
    return <View testID="screenshot-wash:all" style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: CAPTURE_AREA.outside }} />;
  return (
    <>
      {washAround(area).map(({ key, ...band }) => (
        <View key={key} testID={`screenshot-wash:${key}`} style={{ position: "absolute", ...band, backgroundColor: CAPTURE_AREA.outside }} />
      ))}
    </>
  );
}

/** The area: its edge, its handles once it is set, and under it its keys and its size. */
export function Selection({ area, handles, keys }: { area: Area; handles: boolean; keys: string }) {
  return (
    <>
      <Wash area={area} />
      <View
        testID="screenshot-selection"
        style={{ position: "absolute", left: area.x, top: area.y, width: area.width, height: area.height, borderWidth: 1, borderColor: CAPTURE_AREA.edge }}
      />
      {handles
        ? HANDLES.map((handle) => {
            const at = handlePoint(area, handle);
            return (
              <View
                key={handle}
                testID={`screenshot-handle:${handle}`}
                style={{
                  position: "absolute",
                  left: at.x - HANDLE / 2,
                  top: at.y - HANDLE / 2,
                  width: HANDLE,
                  height: HANDLE,
                  borderRadius: RADIUS.thumb,
                  backgroundColor: CAPTURE_AREA.labelInk,
                  borderWidth: 1,
                  borderColor: CAPTURE_AREA.outside,
                }}
              />
            );
          })
        : null}
      <View
        style={{
          position: "absolute",
          left: area.x,
          top: area.y + area.height + SPACE.s,
          minWidth: area.width,
          flexDirection: "row",
          justifyContent: "space-between",
          gap: SPACE.s,
        }}
      >
        <AreaWords words={keys} />
        <AreaWords testID="screenshot-size" words={`${area.width} × ${area.height}`} />
      </View>
    </>
  );
}

/** Window mode: the picked window clear in the wash, ringed, its name and keys by it. */
export function PickedWindow({ frame, words, ring }: { frame: Area; words: string; ring: string }) {
  return (
    <>
      <Wash area={frame} />
      <View
        testID="screenshot-window"
        style={{
          position: "absolute",
          left: frame.x - RING,
          top: frame.y - RING,
          width: frame.width + 2 * RING,
          height: frame.height + 2 * RING,
          borderWidth: RING,
          borderColor: ring,
          borderRadius: RADIUS.check + RING,
        }}
      />
      <View style={{ position: "absolute", left: frame.x + SPACE.page, top: Math.max(SPACE.s, frame.y + frame.height - SPACE.xl - SPACE.page) }}>
        <AreaWords words={words} />
      </View>
    </>
  );
}

/** "Screen held", said once at the top of the screen while the selection starts. */
export function HeldWords() {
  return (
    <View testID="screenshot-held" style={{ position: "absolute", left: 0, right: 0, top: SPACE.xl + SPACE.page, alignItems: "center" }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: SPACE.s,
          paddingHorizontal: SPACE.m,
          paddingVertical: SPACE.xs,
          borderRadius: RADIUS.check * 2,
          backgroundColor: CAPTURE_AREA.labelGround,
        }}
      >
        <Svg markup={PAUSE} size={14} color={CAPTURE_AREA.labelInk} />
        <Text style={{ fontSize: TYPE.secondary.size, color: CAPTURE_AREA.labelInk }}>Screen held · what you see is what you take</Text>
      </View>
    </View>
  );
}
