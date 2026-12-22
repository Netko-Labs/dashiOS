/**
 * A widget's card (CO-11): paper glass, radius 18 (14 for one-row spans),
 * padding 14, no shadow at rest; the compositor draws its rim and hairline.
 * On air it keeps its glass as off air and glows faintly in its own colour,
 * its header carrying "Now" (CO-12, D768, D844): no flood. A card whose agent
 * asks is ringed in attention's pink, 2 wide just outside its edge (CO-11,
 * CO-15). The lock's cards are the same paper glass (LK-4, D807). Redacted on
 * the lock screen, it shows a lock in the corner.
 */

import { Frosted, RADIUS, SPACE } from "@dashios/ui";
import { type SpelledShadow, Svg, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { glyph } from "../shared/inks/index.ts";
import { askRing, type CardColours, type CardLook, cardColours, LookProvider, onAirGlow, REDACT_LOCK, RedactProvider } from "./look.tsx";

/** The ring round a card that asks: its width, drawn this far outside the card's edge. */
const ASK_RING = { width: 2, out: 2 } as const;

export interface CardProps {
  look: CardLook;
  width: number;
  height?: number;
  /** One-row spans and live cards are a little tighter. */
  compact?: boolean;
  padding?: number;
  /** Paper's solid twin, never glass (a preview inside the gallery's glass, GL-2). */
  solid?: boolean;
  testID?: string;
  onPress?: () => void;
  /** Right-click: on a live card, pin it (the design's long press, D403). */
  onContext?: () => void;
  onHoverChange?: (hovered: boolean) => void;
  children: ReactNode;
}

/** The card's corner: a widget's 18, 14 for one row (RA-1, CO-11). */
export const cardRadius = (compact: boolean): number => (compact ? RADIUS.inkCardRow : RADIUS.inkCard);

export function Card({ look, width, height, compact = false, padding, solid = false, testID, onPress, onContext, onHoverChange, children }: CardProps) {
  const colours = cardColours(look);
  const radius = cardRadius(compact);
  const glow = onAirGlow(look);
  const ring = askRing(look);
  const inside = {
    ...(testID ? { testID } : {}),
    ...(onPress ? { onPress } : {}),
    ...(onContext ? { onContextMenu: () => onContext() } : {}),
    ...(onHoverChange ? { onHoverChange } : {}),
  };
  const frame = {
    flex: 1,
    flexDirection: "column" as const,
    alignItems: "stretch" as const,
    padding: padding ?? (compact ? SPACE.inset : SPACE.button),
    borderRadius: radius,
  };
  return (
    <LookProvider value={colours}>
      <RedactProvider value={look.redact}>
        <View style={{ width, ...(height === undefined ? {} : { height }) }}>
          <Frosted {...inside} level="paper" solid={solid} style={{ ...frame, ...(glow ? { shadow: glow as SpelledShadow } : {}) }}>
            {children}
          </Frosted>
          {ring ? <AskRing colour={ring} radius={radius} /> : null}
          {look.redact ? <RedactLock colours={colours} /> : null}
        </View>
      </RedactProvider>
    </LookProvider>
  );
}

function AskRing({ colour, radius }: { colour: string; radius: number }) {
  const out = -ASK_RING.out;
  return (
    <View
      testID="ask-ring"
      style={{
        position: "absolute",
        left: out,
        top: out,
        right: out,
        bottom: out,
        borderRadius: radius + ASK_RING.out,
        borderWidth: ASK_RING.width,
        borderColor: colour,
      }}
    />
  );
}

function RedactLock({ colours }: { colours: CardColours }) {
  return (
    <View style={{ position: "absolute", right: REDACT_LOCK.inset, bottom: REDACT_LOCK.inset }}>
      <Svg markup={glyph("lock")} size={REDACT_LOCK.size} color={colours.faint} />
    </View>
  );
}
