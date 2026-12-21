/** Two masks for the partly cloudy illustration. Every other condition uses its own weather symbol. */
import { ON_COLOUR, SPACE } from "@dashios/ui";
import { Svg, View } from "@mirinjs/metal";
import type { GlyphName } from "../../../shared/inks/index.ts";
import { useWidgetEnv } from "../../env.tsx";
import { span } from "../../layout.ts";
import { useCard } from "../../look.tsx";
import { Glyph } from "../../parts.tsx";

const SKY = { width: 64, height: 56 };
const sky = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 60">${body}</svg>`;
const SUN = sky(
  `<g stroke-width="3.5" stroke="black" stroke-linecap="round">${Array.from({ length: 8 }, (_, i) => `<path d="M45 2v4" transform="rotate(${i * 45} 45 24)"/>`).join("")}</g><circle cx="45" cy="24" r="14"/>`,
);
const CLOUD = "M14 54a11 11 0 1 1 .1-22 16.6 16.6 0 0 1 32.2 1.2A10.5 10.5 0 1 1 48 54Z";
const LIGHT = sky(
  `<defs><linearGradient id="light" x2="0" y2="1"><stop/><stop offset="1" stop-opacity=".42"/></linearGradient></defs><path d="${CLOUD}" fill="url(#light)"/>`,
);
const LAND = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 172 56">
 <defs><clipPath id="card"><rect y="-20" width="172" height="76" rx="18"/></clipPath></defs><g clip-path="url(#card)">
 <path d="M0 16 Q15 17 32 27T76 30Q88 27 96 22T116 18Q124 18 134 10T158 9L172 4V56H0Z" opacity=".16"/>
 <path d="M0 24q13-6 27 3t18 7q13-3 24 2t30-4 16-5q8 1 14-3t12-4 16-4 15-2V56H0Z" opacity=".25"/>
 <path d="M0 25q11 6 21 6t22 9 23 3q15-4 28 1t24-5 21-10 16-3l17-9v39H0Z" opacity=".36"/>
 <path d="M0 40q12-4 24 0t32 7 37 2q28 6 46-5t33-14V56H0Z" opacity=".58"/>
</g></svg>`;

export function WeatherArt({ name, compact }: { name: GlyphName; compact: boolean }) {
  const c = useCard();
  const { colours, tally } = useWidgetEnv();
  const marks = tally.houseDown && c.mark === colours.dimMark.sapphire ? colours.dimMark : colours.mark;
  const size = compact ? SPACE.xl : SKY.height;
  return (
    <View style={{ position: "absolute", right: 0, top: 0, height: SKY.height, width: SKY.width, alignItems: "flex-end", justifyContent: "center" }}>
      {name === "partly" && !compact ? (
        <>
          <Svg markup={SUN} {...SKY} color={marks.yellow} />
          <View style={{ position: "absolute", top: 0, right: 0 }}>
            <Svg markup={sky(`<path d="${CLOUD}"/>`)} {...SKY} color={marks.sapphire} />
          </View>
          <View style={{ position: "absolute", top: 0, right: 0 }}>
            <Svg markup={LIGHT} {...SKY} color={ON_COLOUR} />
          </View>
        </>
      ) : (
        <Glyph name={name} size={size} color={name === "sun" ? marks.yellow : c.mark} />
      )}
    </View>
  );
}

export function Foothills() {
  const c = useCard();
  return (
    <View style={{ position: "absolute", left: 0, bottom: 0 }}>
      <Svg markup={LAND} width={span(2)} height={SKY.height} color={c.mark} />
    </View>
  );
}
