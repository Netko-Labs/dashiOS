/**
 * Settings › Appearance › Accent colour (CO-10, the desktop-settings-* frames): one card under the
 * themes. Its row (SE-8, a knob like Appearance's other rows) names the pick ("Accent colour ·
 * Mauve") over Ristretto's ten discs; under it Tint glass with the wallpaper, as the frames draw the
 * card. A pick is written to settings.json (`appearance.accent`) at once, the shell carries it to
 * every process, and the whole window repaints with it, this card included: the window is the
 * preview, so the card shows no other (D1061). Custom…, the eyedropper and the wallpaper's colour
 * left the row with Mochi (D835).
 */

import { accentLabel, DEFAULT_ACCENT } from "@dashios/ui";
import { Group } from "../../../shared/cards/index.ts";
import { type FlagsStore, useFlags } from "../../../shared/control-center/index.ts";
import { useSettings } from "../../hooks.ts";
import type { SettingsStore } from "../../store.ts";
import { Setting } from "../setting.tsx";
import { Swatches } from "./swatches.tsx";

export interface AccentCardProps {
  flags: FlagsStore;
  settings: SettingsStore;
}

export function AccentCard({ flags, settings }: AccentCardProps) {
  const { dark } = useFlags(flags);
  const chosen = useSettings(settings).data.appearance.accent ?? DEFAULT_ACCENT;
  return (
    <Group testID="appearance-accent">
      <Setting id="appearance/accent" testID="accent-row" title={`Accent colour · ${accentLabel(chosen)}`} stack>
        <Swatches dark={dark} chosen={chosen} onChoose={(name) => settings.patch("appearance", { accent: name === DEFAULT_ACCENT ? undefined : name })} />
      </Setting>
      <Setting id="appearance/tint-glass" control="appearance-tint-glass" />
    </Group>
  );
}
