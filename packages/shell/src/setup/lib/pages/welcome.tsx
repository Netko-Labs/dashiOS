import { Button, SPACE, TYPE, useColors, useTitleFace, WEIGHT } from "@dashi/ui";
import { Text, useWindowChrome, View } from "@mirinjs/metal";
import { useMemo } from "react";
import pkg from "../../../../package.json" with { type: "json" };
import { AppIcon, iconPath } from "../../../shared/apps/index.ts";
import { PAGE_INFO } from "../../flow.ts";
import { SETUP_PAGE } from "../frame.tsx";
import { startInstaller, systemLiveInstaller } from "../live.ts";

/** The welcome's icon: Setup Assistant's own, on its squircle (IC-1). */
const WELCOME_ICON = 80;

/**
 * The first page, as the Mochi set's setup-*.png draws its head: Setup Assistant's icon (Dashi's bowl in rosewater on
 * the squircle, CO-17), "Welcome to DashiOS", the version in the accent's ink under it where the frame says its own
 * (D832: "0.10.0", never v1 or Mochi), and what is coming. Laid out by hand, so the frame draws no heading for it.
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
      {/* Setup Assistant's own icon, rosewater's bowl on milk (CO-17), never the person's accent (CO-2). */}
      <AppIcon source={iconPath("setup")} style={{ width: WELCOME_ICON, height: WELCOME_ICON }} />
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
