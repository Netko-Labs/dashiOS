import { Button, Group, Row, Shortcut, SPACE, TYPE, useColors } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { useSyncExternalStore } from "react";
import { useRegion } from "../../../region/index.ts";
import { useSettings } from "../../../settings-app/hooks.ts";
import { describeLayout } from "../../../settings-app/layouts.ts";
import { useFlags } from "../../../shared/control-center/index.ts";
import { useClockPrefs, usesHour24 } from "../../../shared/time/index.ts";
import { useWifi } from "../../../wifi/index.ts";
import type { SetupContext } from "../context.ts";
import { runSummary } from "../extras/words.ts";

function Value({ children, testID }: { children: string; testID: string }) {
  const colors = useColors();
  return (
    <View testID={testID} style={{ flexShrink: 1, minWidth: 0 }}>
      <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, color: colors.textMuted }}>
        {children}
      </Text>
    </View>
  );
}

/** The one thing to know on day one: a tap of ❖ finds anything. Try it opens the launcher over the assistant. */
function TapToFind({ ctx }: { ctx: SetupContext }) {
  const colors = useColors();
  return (
    <Group testID="setup-launcher">
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.inset, minHeight: 44, paddingHorizontal: SPACE.inset, paddingVertical: SPACE.m }}>
        {/* ❖ is drawn, not typed: text fonts don't reliably carry it (shortcut.tsx). */}
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: SPACE.xs }}>
          <Text style={{ fontSize: TYPE.body.size, color: colors.text }}>Tap</Text>
          <Shortcut keys="❖" color={colors.text} size={13} />
          <Text style={{ fontSize: TYPE.body.size, color: colors.text }}>to find anything</Text>
        </View>
        {ctx.openLauncher && <Button label="Try it" testID="setup-try-launcher" onPress={() => ctx.openLauncher?.()} />}
      </View>
    </Group>
  );
}

/** What was chosen, as System Settings will show it, after how to find anything from here on. */
export function DonePage({ ctx }: { ctx: SetupContext }) {
  const region = useRegion(ctx.region);
  const { keyboard, region: chosen, appearance } = useSettings(ctx.settings).data;
  const { dark } = useFlags(ctx.flags);
  const clock = useClockPrefs();
  const network = useWifi(ctx.wifi).current;
  const extras = runSummary(useSyncExternalStore(ctx.extras.subscribe, ctx.extras.getSnapshot).run);
  const language = region.locales.find((entry) => entry.id === region.language)?.label ?? region.language ?? "Not set";
  const formats = chosen.formats ? (region.locales.find((entry) => entry.id === chosen.formats)?.region ?? chosen.formats) : "Same as language";
  return (
    <>
      <TapToFind ctx={ctx} />
      <Group testID="setup-summary">
        <Row label="Language">
          <Value testID="setup-summary-language">{language}</Value>
        </Row>
        <Row label="Region formats">
          <Value testID="setup-summary-formats">{formats}</Value>
        </Row>
        <Row label="Keyboard">
          <Value testID="setup-summary-keyboard">{describeLayout(ctx.layouts.layouts, keyboard.layout)}</Value>
        </Row>
        {network && (
          <Row label="Wi-Fi">
            <Value testID="setup-summary-wifi">{network.ssid}</Value>
          </Row>
        )}
        <Row label="Time zone">
          <Value testID="setup-summary-timezone">{region.timezone.replaceAll("_", " ")}</Value>
        </Row>
        <Row label="Appearance">
          <Value testID="setup-summary-appearance">{`${appearance.auto ? "Auto" : dark ? "Dark" : "Light"}, ${usesHour24(clock) ? "24-hour" : "12-hour"} clock`}</Value>
        </Row>
        {extras && (
          <Row label="Extras">
            <Value testID="setup-summary-extras">{extras}</Value>
          </Row>
        )}
      </Group>
    </>
  );
}
