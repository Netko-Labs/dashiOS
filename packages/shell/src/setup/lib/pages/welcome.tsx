import { Button, CLEAR, RADIUS, SPACE, TYPE, useColors, useDark, useTitleFace, WEIGHT } from "@dashios/ui";
import { Image, Text, useWindowChrome, View } from "@mirinjs/metal";
import { useMemo, useState } from "react";
import pkg from "../../../../package.json" with { type: "json" };
import { AppIcon, iconPath } from "../../../shared/apps/index.ts";
import { DEFAULT_WALLPAPER, stillPath } from "../../../wallpaper/index.ts";
import { PAGE_INFO } from "../../flow.ts";
import { SETUP_PAGE } from "../frame.tsx";
import { startInstaller, systemLiveInstaller } from "../live.ts";

/** The welcome's icon: Setup Assistant's own, on its squircle (IC-1). */
const WELCOME_ICON = 80;

/** The pillows the bowl sits on (M6, D1191): Mochi's still, as wide as the page, 236 tall, the sheet's corners. */
const WELCOME_HERO = { height: 236, radius: RADIUS.sheet } as const;

/**
 * The bowl on its pillow (M6, decisions.md D1191; the brand's mock-welcome): Mochi's own still in the look showing
 * now, across the page, and Setup's icon (the bowl on its squircle) sitting on its lower edge, half on it.
 */
function BowlOnPillow() {
  const colors = useColors();
  const look = useDark() ? "dark" : "light";
  const [width, setWidth] = useState(0);
  return (
    <View testID="setup-pillow" style={{ alignSelf: "stretch", flexDirection: "column", alignItems: "center" }}>
      <View
        onLayout={(bounds) => setWidth(bounds.width)}
        style={{
          alignSelf: "stretch",
          height: WELCOME_HERO.height,
          borderRadius: WELCOME_HERO.radius,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: colors.separator,
          backgroundColor: CLEAR,
        }}
      >
        {width > 0 && <Image source={stillPath(DEFAULT_WALLPAPER, look)} resizeMode="cover" style={{ width, height: WELCOME_HERO.height }} />}
      </View>
      <View style={{ marginTop: -WELCOME_ICON / 2 }}>
        <AppIcon source={iconPath("setup")} style={{ width: WELCOME_ICON, height: WELCOME_ICON }} />
      </View>
    </View>
  );
}

/**
 * The first page, as the Mochi set's setup-*.png draws its head, on its pillow (M6): Setup Assistant's icon (Dashi's
 * bowl in rosewater on the squircle, CO-17) on Mochi's pillows, "Welcome to DashiOS", the version in the accent's ink
 * under it where the frame says its own (D832: "0.10.0", never v1 or Mochi), and what is coming. Laid out by hand, so
 * the frame draws no heading for it.
 */
export function WelcomePage() {
  const colors = useColors();
  const info = PAGE_INFO.welcome;
  const titleFace = useTitleFace();
  const { controls } = useWindowChrome();
  // Booted from the live ISO: the installer is one click away.
  const installer = useMemo(systemLiveInstaller, []);
  return (
    <View
      style={{
        flex: 1,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: SPACE.gap,
        paddingTop: controls ? 0 : SETUP_PAGE.welcomeTop,
      }}
    >
      {/* Setup Assistant's own icon, rosewater's bowl on milk (CO-17), never the person's accent (CO-2), on its pillow. */}
      <BowlOnPillow />
      <View testID="setup-title" style={{ flexDirection: "column", alignItems: "center" }}>
        <Text style={{ fontSize: TYPE.title.size, ...titleFace, color: colors.text, textAlign: "center" }}>{info.title}</Text>
        <View testID="setup-version">
          <Text style={{ fontSize: TYPE.heading.size, fontWeight: WEIGHT.semibold, color: colors.accentInk, textAlign: "center" }}>{pkg.version}</Text>
        </View>
      </View>
      <View testID="setup-subtitle" style={{ maxWidth: 420 }}>
        <Text style={{ fontSize: TYPE.body.size, color: colors.textMuted, textAlign: "center" }}>{info.subtitle}</Text>
      </View>
      {installer && (
        <View style={{ flexDirection: "column", alignItems: "center", gap: SPACE.s, paddingTop: SPACE.m }}>
          <Button testID="setup-install" label="Install Dashi…" onPress={() => startInstaller(installer)} />
          <Text style={{ fontSize: TYPE.caption.size, color: colors.textMuted, textAlign: "center" }}>
            You are trying Dashi from a USB drive. Install it to keep it.
          </Text>
        </View>
      )}
    </View>
  );
}
