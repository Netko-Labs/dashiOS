/**
 * About This Computer, as the Mochi set draws it (about-light.png, about-dark.png): the wallpaper in use in the look
 * showing now as its picture, a hairline round it; "DashiOS 0.10.0" as a page's title (D832); the machine in plain
 * lines under it (computer.ts); More in Settings… (Settings › About) and OK, the one that goes ahead. On the sheet
 * card, centred on a surface of its own, so regular glass (UI-5, D810).
 */

import { Button, CLEAR, RADIUS, Sheet, SPACE, TYPE, useColors, useDark, useTitleFace } from "@dashi/ui";
import { Image, Text, View } from "@mirinjs/metal";

export interface ComputerInfo {
  title: string;
  lines: readonly string[];
  /** The wallpaper in use as a picture, in a mode; null for none (a video, a development run). */
  picture: (dark: boolean) => string | null;
}

/** The card 340 wide: its picture the wallpaper's 16:10 across the card's inside, at the sheet's radius. */
export const COMPUTER_SHEET = { width: 340, picture: { width: 300, height: 188 }, height: 470 } as const;

function WallpaperPicture({ source }: { source: string }) {
  const colors = useColors();
  const { width, height } = COMPUTER_SHEET.picture;
  return (
    <View
      testID="about-picture"
      style={{ width, height, borderRadius: RADIUS.sheet, overflow: "hidden", borderWidth: 1, borderColor: colors.separator, backgroundColor: CLEAR }}
    >
      <Image source={source} resizeMode="cover" style={{ width, height }} />
    </View>
  );
}

export function ComputerSheet({ info, onMore, onClose }: { info: ComputerInfo; onMore: () => void; onClose: () => void }) {
  const colors = useColors();
  const titleFace = useTitleFace();
  const picture = info.picture(useDark());
  return (
    <Sheet testID="about" place="screen" width={COMPUTER_SHEET.width} onCancel={onClose} onConfirm={onClose}>
      <View style={{ flexDirection: "column", alignItems: "center", gap: SPACE.gap }}>
        {picture !== null && <WallpaperPicture source={picture} />}
        <Text style={{ fontSize: TYPE.title.size, lineHeight: TYPE.title.line, ...titleFace, color: colors.text, textAlign: "center" }}>{info.title}</Text>
        <View testID="about-lines" style={{ flexDirection: "column", alignItems: "center", gap: SPACE.xxs }}>
          {info.lines.map((line) => (
            <Text key={line} numberOfLines={1} style={{ fontSize: TYPE.body.size, lineHeight: TYPE.body.line, color: colors.textMuted, textAlign: "center" }}>
              {line}
            </Text>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: SPACE.s }}>
        <Button testID="about-more" label="More in Settings…" onPress={onMore} />
        <Button testID="about-ok" label="OK" primary onPress={onClose} />
      </View>
    </Sheet>
  );
}
