/**
 * Appearance (docs/design.html, "Settings"): its hero is the themes, Light,
 * Dark and Automatic (dark in the evening), as pictures to pick from (the
 * one Dark Mode control here; Control Center's tile is the same switch).
 * Under them, the accent's ten and Tint glass with the wallpaper (lib/accent/,
 * as the frames draw the card). Automatic is chosen there and only there; while it is, its hours show as
 * the card's first row ("Dark from 7 PM to 7 AM"). Then how it looks: the
 * text size of the shell's surfaces and GTK apps (`appearance.textSize`,
 * text-size.ts), how round windows are (`appearance.cornerRadius`; the
 * shell follows the file, so a pick shows on the open windows at once), the
 * pointer's size (`appearance.pointerSize`, pointer.ts); and on a card of
 * their own, the ring round the focused window (`appearance.highlightActiveWindow`,
 * appearance/window-style.ts) and the glass. Text size, Reduce motion, Reduce
 * transparency and Increase contrast are Accessibility's (D1164).
 */

import { CLEAR, DARK_CONTROLS, DEFAULT_ACCENT, LIGHT_CONTROLS, PictureChoice, RADIUS, SHADOW, SPACE, toneOf, useAccent, useDark } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { AUTO_DARK_FROM, AUTO_DARK_TO } from "../appearance/auto.ts";
import { DEFAULT_CORNERS, isCornerName } from "../shared/appearance/index.ts";
import { Caption, Group } from "../shared/cards/index.ts";
import { type FlagsStore, useFlags } from "../shared/control-center/index.ts";
import { paneTitle } from "../shared/settings/index.ts";
import { useSettings } from "./hooks.ts";
import { AccentCard } from "./lib/accent/card.tsx";
import { clockLabel } from "./lib/night.ts";
import { Setting } from "./lib/setting.tsx";
import { CORNER_OPTIONS } from "./registry/appearance.ts";
import { Spot } from "./spot.tsx";
import type { SettingsStore } from "./store.ts";
import { Choices, Hero, Page } from "./ui.tsx";

/**
 * A theme's picture in that theme's own tokens, as the Appearance frames draw it: its ground, the menu bar's strip
 * along the top, a window at the left (white under a soft shadow by day; the raised step with its hairline by
 * night) and a pill of the accent beside it, in the accent's mark for the mode showing (D1062).
 */
const THEME = {
  light: { ground: LIGHT_CONTROLS.surface, bar: LIGHT_CONTROLS.card, window: LIGHT_CONTROLS.card, edge: CLEAR, shadow: SHADOW.sm },
  dark: { ground: DARK_CONTROLS.surface, bar: DARK_CONTROLS.off, window: DARK_CONTROLS.off, edge: DARK_CONTROLS.line, shadow: undefined },
} as const;

type Theme = (typeof THEME)[keyof typeof THEME];

/**
 * A theme's picture: 84 tall at radius 14, ringed 4 out when chosen (design.html, "Settings": Hero). Its parts as the
 * frames place them: the bar's strip 9 tall; the window 22 down, 48 tall, from a tenth in, half the width; the pill
 * 28 down, 11 tall, a fifth of the width, a tenth from the right.
 */
const THEME_PICTURE = {
  height: 84,
  radius: 14,
  room: SPACE.xs,
  bar: 9,
  window: { top: 22, height: 48, before: "10%", width: "51%" },
  pill: { top: 28, height: 11, after: "9%", width: "21%" },
} as const;

/** The picture: the bar's strip, the window, the accent's pill; `ground` false leaves the ground to its holder (Automatic's halves). */
function ThemePicture({ theme, ground = true }: { theme: Theme; ground?: boolean }) {
  const accent = toneOf(useAccent() ?? DEFAULT_ACCENT, useDark()).mark;
  const { window, pill } = THEME_PICTURE;
  return (
    <View style={{ flex: 1, position: "relative", overflow: "hidden", borderRadius: THEME_PICTURE.radius, backgroundColor: ground ? theme.ground : CLEAR }}>
      <View style={{ position: "absolute", left: 0, top: 0, right: 0, height: THEME_PICTURE.bar, backgroundColor: theme.bar }} />
      <View style={{ position: "absolute", left: 0, right: 0, top: window.top, height: window.height, flexDirection: "row" }}>
        <View style={{ width: window.before }} />
        <View
          style={{
            width: window.width,
            borderRadius: RADIUS.control,
            backgroundColor: theme.window,
            borderWidth: 1,
            borderColor: theme.edge,
            ...(theme.shadow ? { shadow: theme.shadow } : {}),
          }}
        />
      </View>
      <View style={{ position: "absolute", left: 0, right: 0, top: pill.top, height: pill.height, flexDirection: "row", justifyContent: "flex-end" }}>
        <View style={{ width: pill.width, borderRadius: RADIUS.row, backgroundColor: accent }} />
        <View style={{ width: pill.after }} />
      </View>
    </View>
  );
}

/** A theme to pick: its picture and its name under it, ringed in the on colour when chosen (CO-9). */
function ThemeChoice({
  label,
  selected,
  testID,
  onPress,
  children,
}: {
  label: string;
  selected: boolean;
  testID: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    // A Tab stop in the themes' group: the arrows move between them, Space or Return picks one (KB-1).
    <PictureChoice
      testID={testID}
      label={label}
      caption={label}
      chosen={selected}
      onPress={onPress}
      radius={THEME_PICTURE.radius}
      room={THEME_PICTURE.room}
      grow
    >
      <View style={{ width: "100%", height: THEME_PICTURE.height, flexDirection: "row" }}>{children}</View>
    </PictureChoice>
  );
}

/** Which of Light, Dark, and Automatic is chosen, as Recently changed says it. */
const modeWord = (auto: boolean, dark: boolean): string => (auto ? "Automatic" : dark ? "Dark" : "Light");

/**
 * Light, Dark, and Automatic as pictures to pick from. Light and Dark are Control Center's Dark Mode
 * switch; Automatic (settings.json `appearance.auto`) lets the shell flip it by the time of day.
 */
export function AppearancePreviews({ flags, settings }: { flags: FlagsStore; settings: SettingsStore }) {
  const { dark } = useFlags(flags);
  const { appearance } = useSettings(settings).data;
  const auto = appearance.auto === true;
  const now = modeWord(auto, dark);
  // One choice, one entry in Recently changed: Automatic off and Dark Mode on are "Appearance: Dark".
  const choose = (to: string, change: () => void) =>
    settings.changes.group({ name: "Appearance", menu: "Appearance", from: now, to, row: "appearance/dark-mode" }, change);
  const pick = (next: boolean) =>
    choose(modeWord(false, next), () => {
      settings.patch("appearance", { auto: undefined });
      const from = flags.getSnapshot().dark;
      flags.set({ dark: next });
      settings.changes.record([{ key: "flags.dark", from, to: next }]);
    });
  return (
    // One Tab stop, entered at the chosen theme (KB-1).
    <View testID="appearance-mode" focusGroup accessibilityRole="listbox" style={{ flex: 1, flexDirection: "row", gap: SPACE.inset }}>
      <ThemeChoice testID="appearance-light" label="Light" selected={!auto && !dark} onPress={() => pick(false)}>
        <ThemePicture theme={THEME.light} />
      </ThemeChoice>
      <ThemeChoice testID="appearance-dark" label="Dark" selected={!auto && dark} onPress={() => pick(true)}>
        <ThemePicture theme={THEME.dark} />
      </ThemeChoice>
      <ThemeChoice
        testID="appearance-auto"
        label="Automatic"
        selected={auto}
        onPress={() => choose("Automatic", () => settings.patch("appearance", { auto: true }))}
      >
        {/* Metal clips to rectangles, so each half rounds its own outer corners and squares the inner ones with a patch. */}
        <View
          style={{
            flex: 1,
            flexDirection: "column",
            overflow: "hidden",
            alignItems: "flex-start",
            borderRadius: THEME_PICTURE.radius,
            backgroundColor: THEME.light.ground,
          }}
        >
          <View style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 14, backgroundColor: THEME.light.ground }} />
          <View style={{ width: "200%", height: THEME_PICTURE.height, flexDirection: "row" }}>
            <ThemePicture theme={THEME.light} ground={false} />
          </View>
        </View>
        <View
          style={{
            flex: 1,
            flexDirection: "column",
            overflow: "hidden",
            alignItems: "flex-end",
            borderRadius: THEME_PICTURE.radius,
            backgroundColor: THEME.dark.ground,
          }}
        >
          <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 14, backgroundColor: THEME.dark.ground }} />
          <View style={{ width: "200%", height: THEME_PICTURE.height, flexDirection: "row" }}>
            <ThemePicture theme={THEME.dark} ground={false} />
          </View>
        </View>
      </ThemeChoice>
    </View>
  );
}

/** How round windows are, as pills. */
export function CornerChoices({ settings }: { settings: SettingsStore }) {
  const { appearance } = useSettings(settings).data;
  return (
    <Choices
      testID="appearance-corners"
      value={appearance.cornerRadius ?? DEFAULT_CORNERS}
      options={CORNER_OPTIONS}
      onChange={(cornerRadius) => isCornerName(cornerRadius) && settings.patch("appearance", { cornerRadius })}
    />
  );
}

/** Automatic's hours, as its row says them: "Dark from 7 PM to 7 AM". */
export const automaticHours = (): string => `Dark from ${clockLabel(AUTO_DARK_FROM)} to ${clockLabel(AUTO_DARK_TO)}`;

export function AppearancePane({ flags, settings }: { flags: FlagsStore; settings: SettingsStore }) {
  const auto = useSettings(settings).data.appearance.auto === true;
  const hero = (
    <Hero testID="appearance-hero">
      <AppearancePreviews flags={flags} settings={settings} />
    </Hero>
  );
  return (
    <Page title="Appearance">
      {/* The themes are Dark Mode's only control, and Automatic's: a link or the launcher's rows land here (on the hours while Automatic is chosen). */}
      <Spot id="appearance/dark-mode">{auto ? hero : <Spot id="appearance/automatic">{hero}</Spot>}</Spot>
      <AccentCard flags={flags} settings={settings} />
      <Group testID="appearance-look">
        {auto && (
          <Setting
            id="appearance/automatic"
            testID="appearance-automatic-hours"
            title={automaticHours()}
            detail="Automatic's hours. Light the rest of the day."
          />
        )}
        <Setting id="appearance/window-corners" detail={null} stack={false}>
          <CornerChoices settings={settings} />
        </Setting>
        <Setting id="appearance/pointer-size" detail={null} stack={false} control="appearance-pointer-size" />
      </Group>
      <Group testID="appearance-glass">
        <Setting id="appearance/highlight-active-window" control="appearance-highlight-window" />
        <Setting id="appearance/glass-for-apps" control="appearance-glass-for-apps" />
        <Setting id="appearance/other-icons" control="appearance-other-icons" />
      </Group>
      <Caption>
        Light and Dark are the same choice as Dark in Quick controls. The accent never colours a widget, the agents' mauve, the microphone, an error or
        something that asks: those keep their meaning whatever you pick. Other apps follow it where they can.
      </Caption>
    </Page>
  );
}

/**
 * Accessibility (decisions.md D1164; the roast's `mock-pane`): second in the sidebar, one click from the top, every
 * switch a person may need to see the screen, in plain words: Text size, Increase contrast, Reduce transparency,
 * Add words and shapes, Reduce motion. They were Appearance's, Reduce motion under its fold, and a person had to know
 * the word to find them. The lock and the login screen offer the same switches on their Accessibility bead.
 */
export function AccessibilityPane() {
  return (
    <Page title={paneTitle("accessibility")}>
      <Caption above>Seeing</Caption>
      <Group testID="accessibility-seeing">
        <Setting id="accessibility/text-size" detail={null} stack={false} control="accessibility-text-size" />
        <Setting id="accessibility/increase-contrast" control="accessibility-increase-contrast" />
        <Setting id="accessibility/reduce-transparency" control="accessibility-reduce-transparency" />
        <Setting id="accessibility/words-and-shapes" control="accessibility-words-and-shapes" />
        <Setting id="accessibility/reduce-motion" control="accessibility-reduce-motion" />
      </Group>
      <Caption>The lock and the login screen have these too, on the Accessibility bead beside power.</Caption>
      <Caption above>Typing</Caption>
      <Group testID="accessibility-typing">
        <Setting id="accessibility/blink-caret" control="accessibility-blink-caret" />
      </Group>
    </Page>
  );
}

/** Appearance, or Accessibility beside it (D1164): the two panes of how the desktop looks and reads. */
export function LookPane({ id, flags, settings }: { id: "appearance" | "accessibility"; flags: FlagsStore; settings: SettingsStore }) {
  return id === "accessibility" ? <AccessibilityPane /> : <AppearancePane flags={flags} settings={settings} />;
}
