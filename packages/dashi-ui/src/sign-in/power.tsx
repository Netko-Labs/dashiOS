/**
 * Power, tucked away (LK-4, lock2's `power.png`; decisions.md D985): a `bead` of glass at the bottom right that
 * opens Sleep, Restart… and Shut Down… over it. The last two ask first: the row says "Click again to
 * Restart" and only a second press within `CONFIRM_MS` does it, so a stray click can't turn the machine off.
 * The rows are a menu's (a glyph, the words, the pointer's wash); Esc and a press elsewhere close it. Where
 * power goes is the host's.
 */

import { Svg, Text, View } from "@mirinjs/metal";
import { type ReactNode, useEffect, useState } from "react";
import { Frosted } from "../frosted.tsx";
import { RESTART, SHUT_DOWN, SLEEP } from "../glyphs.ts";
import { MENU } from "../menu-place.ts";
import { CLEAR, LOCK_SCREEN, type LoginColors, pill, SPACE, scaled, useTextSize, useType } from "../theme/index.ts";

export type PowerAction = "sleep" | "restart" | "shutdown";

/** How long Restart… and Shut Down… wait for their second press. */
export const CONFIRM_MS = 3000;

const ROWS: readonly { what: PowerAction; label: string; armed: string; glyph: string }[] = [
  { what: "sleep", label: "Sleep", armed: "Sleep", glyph: SLEEP },
  { what: "restart", label: "Restart…", armed: "Click again to Restart", glyph: RESTART },
  { what: "shutdown", label: "Shut Down…", armed: "Click again to Shut Down", glyph: SHUT_DOWN },
];

const { bead, beadGlyph, menuWidth, beadGap } = LOCK_SCREEN.reach;

/** Which row waits for its second press, and a press: Sleep goes at once, the others on their second. */
function useArming(onPower: (what: PowerAction) => void): [PowerAction | null, (what: PowerAction) => void] {
  const [armed, setArmed] = useState<PowerAction | null>(null);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(null), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [armed]);
  const press = (what: PowerAction): void => {
    if (what !== "sleep" && armed !== what) return setArmed(what);
    setArmed(null);
    onPower(what);
  };
  return [armed, press];
}

export interface PowerBeadProps {
  onPower: (what: PowerAction) => void;
  colors: LoginColors;
  /** It may show: the rest of the reach arriving fades it in (LK-4). */
  opacity?: number;
}

/** The bead and, open, its menu over it; the host places it (bottom right, `beadInset` in). */
export function PowerBead({ onPower, colors, opacity = 1 }: PowerBeadProps): ReactNode {
  const [open, setOpen] = useState(false);
  const [armed, press] = useArming(onPower);
  return (
    <View style={{ flexDirection: "column", alignItems: "flex-end", gap: beadGap, opacity }}>
      {open ? (
        <Frosted level="regular" testID="login-power-menu" style={{ width: menuWidth, padding: MENU.padding, borderRadius: MENU.radius }}>
          {ROWS.map((row) => (
            <PowerRow
              key={row.what}
              label={armed === row.what ? row.armed : row.label}
              glyph={row.glyph}
              colors={colors}
              onPress={() => press(row.what)}
              testID={`login-${row.what}`}
            />
          ))}
        </Frosted>
      ) : null}
      <Frosted
        level="thin"
        testID="login-power"
        focusable
        accessibilityRole="button"
        accessibilityLabel="Power"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ width: bead, height: bead, borderRadius: pill(bead), alignItems: "center", justifyContent: "center" }}
      >
        <Svg markup={SHUT_DOWN} size={beadGlyph} color={colors.ink} />
      </Frosted>
    </View>
  );
}

function PowerRow({ label, glyph, colors, onPress, testID }: { label: string; glyph: string; colors: LoginColors; onPress: () => void; testID: string }) {
  const [over, setOver] = useState(false);
  const type = useType();
  const size = useTextSize();
  return (
    <View
      testID={testID}
      focusable
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      onPress={onPress}
      onHoverChange={setOver}
      style={{
        height: scaled(MENU.row, size),
        paddingHorizontal: MENU.inset,
        borderRadius: MENU.rowRadius,
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.m,
        backgroundColor: over ? colors.button : CLEAR,
      }}
    >
      <Svg markup={glyph} size={type.body.size} color={colors.ink} />
      <Text style={{ fontSize: type.body.size, color: colors.ink }}>{label}</Text>
    </View>
  );
}
