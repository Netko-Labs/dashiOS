/** The glow is four shallow SVG masks and a few soft pools of light.
 * Only their tint and opacity change with speech. Never cache one SVG per level. */
import { MOTION, RISTRETTO, RISTRETTO_NEUTRALS } from "@dashios/ui";
import { Svg, useHostProtocol, View } from "@mirinjs/metal";
import { memo, useSyncExternalStore } from "react";
import type { Cell } from "../../shared/pill/index.ts";

export type Mood = "listen" | "speak" | "think" | "rest";
type Meter = Pick<Cell<number>, "subscribe" | "getSnapshot">;
type Size = { width: number; height: number };
type Side = "top" | "bottom" | "left" | "right";

const DEPTH = 52;
const { sky, lavender, pink, yellow, mauve, peach, sapphire } = RISTRETTO;
const lights = {
  listen: [sky.dark, lavender.dark, pink.dark, yellow.dark, peach.dark],
  speak: [lavender.dark, sapphire.dark, sky.dark, lavender.dark, mauve.dark],
  think: [lavender.dark, mauve.dark, pink.dark, lavender.dark, mauve.dark],
} as const;
const axis = { top: 'x2="0" y2="1"', bottom: 'y1="1" x2="0" y2="0"', left: 'x2="1"', right: 'x1="1" x2="0"' };
const rim = [
  [0, 1],
  [0.03, 0.94],
  [0.065, 0.54],
  [0.22, 0.29],
  [0.55, 0.1],
  [1, 0],
] as const;
const shade = [
  [0, 0.97],
  [0.37, 0.92],
  [0.55, 0.78],
  [0.78, 0.33],
  [1, 0],
] as const;

function mask(width: number, height: number, side: Side, veil = false, spot = false): string {
  const stops = (veil ? shade : rim).map(([at, alpha]) => `<stop offset="${at}" stop-opacity="${alpha}"/>`).join("");
  const fade = `<linearGradient id="fade" ${axis[side]}>${stops}</linearGradient>`;
  const pool = '<radialGradient id="pool"><stop offset="0"/><stop offset="1" stop-opacity="0"/></radialGradient>';
  const shape = spot ? '<ellipse cx="50%" cy="100%" rx="50%" ry="100%" fill="url(#pool)"/>' : '<rect width="100%" height="100%" fill="url(#fade)"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs>${fade}${pool}</defs>${shape}</svg>`;
}

export const Veil = memo(function Veil({ width, height }: Size) {
  return (
    <View style={{ position: "absolute", left: 0, bottom: 0 }}>
      <Svg markup={mask(width, height, "bottom", true)} width={width} height={height} color={RISTRETTO_NEUTRALS.dark.card} />
    </View>
  );
});

const never = () => () => {};
const quiet = () => 0;

export function EdgeGlow({
  width,
  height,
  mood,
  meter,
  word,
  intensity,
  still,
}: Size & { mood: Exclude<Mood, "rest">; meter: Meter | null; word: number; intensity: number; still: boolean }) {
  const level = useSyncExternalStore(meter?.subscribe ?? never, meter?.getSnapshot ?? quiet);
  const ease = useHostProtocol()?.motion && !still ? { transitionMs: MOTION.quick } : {};
  const [left, top, centre, bottom, right] = lights[mood];
  const energy = mood === "listen" ? Math.min(1, level * 2) : (word % 3) / 3;
  const poolPosition = (index: number) => (width * (index + 0.5)) / 3 - pool / 2;
  const pool = Math.round(width * 0.55);
  const edge = (side: Side, color: string) => {
    const across = side === "top" || side === "bottom";
    const w = across ? width : DEPTH;
    const h = across ? DEPTH : height;
    const position = across ? { left: 0, [side]: 0 } : { top: 0, [side]: 0 };
    const opacity = Math.min(1, intensity * ((side === "top" ? 0.5 : 0.73) + energy * 0.22));
    return (
      <View style={{ position: "absolute", ...position, opacity, ...ease }}>
        <Svg markup={mask(w, h, side)} width={w} height={h} color={color} />
      </View>
    );
  };
  return (
    <View testID={`edge-glow:${mood}`} style={{ position: "absolute", left: 0, top: 0, width, height, overflow: "hidden" }}>
      {edge("top", top)}
      {edge("left", left)}
      {edge("right", right)}
      {edge("bottom", bottom)}
      {[left, centre, right].map((color, index) => {
        const opacity = intensity * (0.17 + energy * (mood === "speak" && word % 3 === index ? 0.42 : 0.19));
        return (
          <View key={index} style={{ position: "absolute", opacity, ...ease, left: poolPosition(index), bottom: 0 }}>
            <Svg markup={mask(pool, DEPTH, "bottom", false, true)} width={pool} height={DEPTH} color={color} />
          </View>
        );
      })}
    </View>
  );
}
