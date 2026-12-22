/**
 * The gallery's token pages: every color of the palette, the grounds,
 * Ristretto's fifteen by the job each does, and the type, each drawn from
 * @dashios/ui's own values in the mode of its column, with its name and its
 * value.
 */

import {
  contrastRatio,
  ON_COLOUR,
  type Palette,
  RADIUS,
  RISTRETTO_NAMES,
  SPACE,
  type Surface,
  TEXT_SIZES,
  TYPE,
  toneOf,
  useColors,
  useDark,
  useSurface,
  WEIGHT,
} from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { Exhibit, Inked, PageBody } from "../specimen.tsx";

/** A chip of `color` on the card, its name, its value, and (for an ink) its contrast on the window. */
function Swatch({ name, color, ratio }: { name: string; color: string; ratio?: number }) {
  const colors = useColors();
  const surface = useSurface();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.m, height: 26 }}>
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: RADIUS.row,
          backgroundColor: surface.card,
          borderWidth: 1,
          borderColor: colors.separator,
          overflow: "hidden",
        }}
      >
        <View style={{ flex: 1, backgroundColor: color }} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.text }}>
          {name}
        </Text>
      </View>
      {ratio !== undefined && <Text style={{ fontSize: TYPE.caption.size, color: colors.textMuted }}>{`${ratio.toFixed(2)}:1`}</Text>}
      <Text style={{ fontSize: TYPE.caption.size, color: colors.textMuted, fontFamily: "monospace" }}>{color}</Text>
    </View>
  );
}

/** The words text is drawn in: their contrast on the window is worth showing beside them. */
const WORDS: ReadonlySet<keyof Palette> = new Set([
  "text",
  "textMuted",
  "textDisabled",
  "error",
  "warning",
  "success",
  "attention",
  "link",
  "agentInk",
  "accentInk",
]);

function PaletteSwatches() {
  const colors = useColors();
  const surface = useSurface();
  return (
    <View style={{ flexDirection: "column", gap: SPACE.xxs }}>
      {(Object.keys(colors) as Array<keyof Palette>).map((name) => (
        <Swatch key={name} name={name} color={colors[name]} {...(WORDS.has(name) ? { ratio: contrastRatio(colors[name], surface.window) } : {})} />
      ))}
    </View>
  );
}

export function ColorsPage() {
  return (
    <PageBody>
      <Exhibit title="Palette" note="Every color Dashi paints with (theme/palette.ts); an ink shows its contrast on the window.">
        <PaletteSwatches />
      </Exhibit>
    </PageBody>
  );
}

function SurfaceSwatches() {
  const surface = useSurface();
  return (
    <View style={{ flexDirection: "column", gap: SPACE.xxs }}>
      {(Object.keys(surface) as Array<keyof Surface>).map((name) => (
        <Swatch key={name} name={name} color={surface[name]} />
      ))}
    </View>
  );
}

export function GroundsPage() {
  return (
    <PageBody>
      <Exhibit title="Grounds" note="The solid grounds a window paints on (theme/surface.ts): the window, its sidebar, a card, a field, a table's stripe.">
        <SurfaceSwatches />
      </Exhibit>
    </PageBody>
  );
}

/** One of Ristretto's fifteen in the column's mode: its fill under a white letter, its name, its mark and its ink. */
function Tone({ name }: { name: (typeof RISTRETTO_NAMES)[number] }) {
  const colors = useColors();
  const tone = toneOf(name, useDark());
  return (
    <View style={{ width: 72, flexDirection: "column", alignItems: "center", gap: SPACE.xs }}>
      <View style={{ width: 44, height: 44, borderRadius: RADIUS.card, alignItems: "center", justifyContent: "center", backgroundColor: tone.fill }}>
        <Text style={{ fontSize: TYPE.heading.size, fontWeight: WEIGHT.bold, color: ON_COLOUR }}>{name.slice(0, 1).toUpperCase()}</Text>
      </View>
      <Text style={{ fontSize: TYPE.caption.size, color: colors.text }}>{name}</Text>
      <Text style={{ fontSize: TYPE.caption.size, color: tone.ink, fontFamily: "monospace" }}>{tone.mark}</Text>
    </View>
  );
}

export function RistrettoPage() {
  return (
    <PageBody>
      <Exhibit
        title="Ristretto"
        note="The fifteen (theme/ristretto.ts), each by its job in this mode: its fill under white words, its mark's value in its ink. Colour that only tells things apart takes them in CO-16's order."
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.gap }}>
          {RISTRETTO_NAMES.map((name) => (
            <Tone key={name} name={name} />
          ))}
        </View>
      </Exhibit>
    </PageBody>
  );
}

/** The type scale (docs/design.html, Type): each size with its job. */
const SCALE: ReadonlyArray<{ size: number; weight: "normal" | "semibold" | "bold"; job: string }> = [
  { size: 20, weight: "bold", job: "A page title" },
  { size: 15, weight: "semibold", job: "An empty state's title" },
  { size: 13, weight: "bold", job: "A window's title, a sheet's question" },
  { size: 13, weight: "normal", job: "Body text and labels" },
  { size: 12, weight: "normal", job: "Secondary words, a message" },
  { size: 11, weight: "semibold", job: "A section heading" },
  { size: 11, weight: "normal", job: "A caption, a detail" },
];

export function TypePage() {
  return (
    <PageBody>
      <Exhibit title="Type scale" note="Weights are 400, 600 and 700 only, and no size is fractional.">
        <Inked>
          {(colors) =>
            SCALE.map((step) => (
              <View key={`${step.size}:${step.weight}`} style={{ flexDirection: "row", alignItems: "center", gap: SPACE.gap }}>
                <View style={{ width: 70, flexShrink: 0 }}>
                  <Text
                    style={{ fontSize: TYPE.caption.size, color: colors.textMuted }}
                  >{`${step.size} ${step.weight === "normal" ? "Regular" : step.weight === "bold" ? "Bold" : "SemiBold"}`}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ fontSize: step.size, fontWeight: step.weight, color: colors.text }}>
                    {step.job}
                  </Text>
                </View>
              </View>
            ))
          }
        </Inked>
      </Exhibit>
      <Exhibit title="Text size" note="Settings › Appearance › Text size multiplies every size by one of these.">
        <Inked>
          {(colors) => (
            <Text style={{ fontSize: TYPE.secondary.size, color: colors.text }}>{TEXT_SIZES.map((size) => `${Math.round(size * 100)}%`).join(" · ")}</Text>
          )}
        </Inked>
      </Exhibit>
    </PageBody>
  );
}
