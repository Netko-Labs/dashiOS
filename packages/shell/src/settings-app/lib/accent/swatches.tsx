/**
 * The accent's ten (Settings › Appearance, CO-10; the desktop-settings-* frames): Ristretto's ten
 * discs in a row, mauve first, each in its own tone (its Light tone by day, its Dark tone by night),
 * the chosen one ringed in the text colour (the choices are colours themselves: PictureChoice's ink
 * ring). The row above names the pick ("Accent colour · Mauve"), so the discs carry no words of their
 * own. One Tab stop: the arrows move along it (KB-1).
 */

import { ACCENT_CHOICES, type AccentName, accentLabel, PictureChoice, RISTRETTO } from "@dashios/ui";
import { View } from "@mirinjs/metal";

/** A disc, and the cell it sits in with its ring. */
export const SWATCH = { size: 18, cell: 26 } as const;

export interface SwatchesProps {
  dark: boolean;
  chosen: AccentName;
  onChoose: (name: AccentName) => void;
}

export function Swatches({ dark, chosen, onChoose }: SwatchesProps) {
  return (
    <View testID="accent-swatches" focusGroup accessibilityRole="listbox" style={{ flexDirection: "row", alignItems: "flex-start", flexWrap: "wrap" }}>
      {ACCENT_CHOICES.map((name) => (
        <PictureChoice
          key={name}
          testID={`accent-${name}`}
          label={accentLabel(name)}
          ring="ink"
          chosen={chosen === name}
          radius={SWATCH.size / 2}
          width={SWATCH.cell}
          onPress={() => onChoose(name)}
        >
          <View style={{ width: SWATCH.size, height: SWATCH.size, borderRadius: SWATCH.size / 2, backgroundColor: RISTRETTO[name][dark ? "dark" : "light"] }} />
        </PictureChoice>
      ))}
    </View>
  );
}
