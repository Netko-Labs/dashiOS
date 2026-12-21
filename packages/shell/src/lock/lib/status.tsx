/**
 * The status at the top right (LK-4, LK-1; decisions.md D991): reaching to sign in, the keyboard's layout
 * ("EN"), Wi-Fi when it is joined, and the battery with its number; at rest nothing, unless the battery is under
 * 10 %, which shows its glyph and number. The words are the lock's (the text colour by day, white by night).
 */

import { LOCK_SCREEN, type LoginColors, SPACE, TYPE, WEIGHT, WIFI } from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import { glyph } from "../../shared/inks/index.ts";
import type { Battery, Network } from "../../system/index.ts";

/** What the status says: the layout's short name, the network, the battery. */
export interface LockStatus {
  layout: string | null;
  network: Network | null;
  battery: Battery | null;
}

/** The layouts English is typed with, named "EN" as the frames do. */
const ENGLISH = new Set(["us", "gb", "au", "ca", "ie", "nz", "za", "in"]);

/** The first xkb layout as two capitals: "us" → "EN", "de" → "DE"; none for none. */
export function layoutLabel(layouts: string | undefined): string | null {
  const first = layouts?.split(",")[0]?.trim().toLowerCase();
  if (!first) return null;
  return ENGLISH.has(first) ? "EN" : first.slice(0, 2).toUpperCase();
}

/** Under this the battery shows at rest too. */
export const isLow = (battery: Battery | null): boolean => battery !== null && battery.state === "discharging" && battery.percent < LOCK_SCREEN.rest.lowBattery;

const { statusGlyph } = LOCK_SCREEN.reach;

function BatteryWords({ battery, colors }: { battery: Battery; colors: LoginColors }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.xs }}>
      <Svg markup={glyph("battery")} size={statusGlyph} color={colors.ink} />
      <Text style={{ fontSize: TYPE.body.size, color: colors.ink }}>{`${battery.percent}%`}</Text>
    </View>
  );
}

export function StatusRow({ status, colors, opacity }: { status: LockStatus; colors: LoginColors; opacity: number }) {
  const spoken = [status.layout, status.network?.kind === "wifi" ? "Wi-Fi" : null, status.battery ? `battery ${status.battery.percent}%` : null]
    .filter(Boolean)
    .join(", ");
  return (
    <View testID="lock-status" accessibilityLabel={spoken} style={{ flexDirection: "row", alignItems: "center", gap: SPACE.inset, opacity }}>
      {status.layout ? <Text style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.semibold, color: colors.ink }}>{status.layout}</Text> : null}
      {status.network?.kind === "wifi" ? <Svg markup={WIFI} size={statusGlyph} color={colors.ink} /> : null}
      {status.battery ? <BatteryWords battery={status.battery} colors={colors} /> : null}
    </View>
  );
}

/** At rest: the battery alone, when it is low (LK-1). */
export function LowBattery({ battery, colors }: { battery: Battery | null; colors: LoginColors }) {
  if (!battery || !isLow(battery)) return null;
  return (
    <View testID="lock-low-battery" accessibilityLabel={`Battery low, ${battery.percent}%`}>
      <BatteryWords battery={battery} colors={colors} />
    </View>
  );
}
