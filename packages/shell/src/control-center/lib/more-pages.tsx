/**
 * Control Center's Display and Focus pages (design.html CC-5, CC-6; decisions.md D765, D785), grown out
 * of their tiles as every page is (page-parts.tsx). Display: a flat slider for each screen Dashi can dim
 * (the built-in one's backlight, a monitor's over DDC/CI), the one it opened on first, Night Shift and Dark as rows with switches, Displays Settings…. Focus: for how long, each choice saying
 * until when, the one in effect on; what Focus holds back; Notifications Settings….
 */

import { SliderTile, Switch } from "@dashios/ui";
import { SUN } from "../../glyphs.ts";
import { useFlags } from "../../shared/control-center/index.ts";
import { glyph } from "../../shared/inks/index.ts";
import { useClockPrefs } from "../../shared/time/index.ts";
import { type ControlSnapshot, percentText } from "../catalog.ts";
import { BUILT_IN, type DimmableScreen } from "../devices.ts";
import { chooseFocus, type FocusChoice, focusChoices, focusChosen, focusDetail, untilWords } from "../focus.ts";
import { CONTRAST, MOON, SUNSET } from "../glyphs.ts";
import { GRID } from "../layout.ts";
import { PAGE_ROW, PageBody, PageFoot, PageHeader, PageNote, PageRow } from "../page-parts.tsx";
import type { ControlCenterProps } from "../panel.tsx";
import { setScreenLevel } from "./control-actions.ts";

/** The page's inner width: the panel less its padding. */
const INNER = GRID.width - 2 * GRID.padding;

/** What Focus holds back, in one line (CC-6). */
export const FOCUS_NOTE = "Banners wait in the area. Agents’ questions still ask.";

export function DisplayPage({ props, snapshot, onBack }: { props: ControlCenterProps; snapshot: ControlSnapshot; onBack: () => void }) {
  const { flags } = props;
  const level = snapshot.brightness;
  // Every screen Dashi can dim, the one it opened on first (CC-5); without monitors, the built-in screen alone.
  const screens: readonly DimmableScreen[] = snapshot.screens ?? (level === null ? [] : [{ ...BUILT_IN, level }]);
  const here = screens[0];
  return (
    <>
      <PageHeader testID="display-header" title="Display" detail={here ? `${here.name} · ${percentText(here.level)}` : null} on={false} onBack={onBack} />
      <PageBody>
        {screens.map((screen, index) => (
          <SliderTile
            key={screen.id}
            look={{
              testID: index === 0 ? "display-brightness" : `display-brightness:${screen.id}`,
              // One screen: "Brightness", as before; several: each by its name.
              title: screens.length > 1 ? screen.name : "Brightness",
              glyph: SUN,
              level: screen.level,
              value: percentText(screen.level),
              width: INNER,
              height: PAGE_ROW.height,
            }}
            standing={false}
            onLevel={(next) => setScreenLevel(props, screen.id, next)}
          />
        ))}
        <PageRow
          testID="display-night"
          label="Night Shift"
          subtitle="Sunset to sunrise"
          glyph={SUNSET}
          onPress={() => flags.toggle("night")}
          control={
            <Switch
              testID="display-night-switch"
              look="panel"
              label="Night Shift"
              on={snapshot.night}
              focusable={false}
              onChange={() => flags.toggle("night")}
            />
          }
        />
        <PageRow
          testID="display-dark"
          label="Dark"
          subtitle="Follows the time of day"
          glyph={CONTRAST}
          onPress={() => flags.toggle("dark")}
          control={<Switch testID="display-dark-switch" look="panel" label="Dark" on={snapshot.dark} focusable={false} onChange={() => flags.toggle("dark")} />}
        />
        {props.onSettings && <PageFoot testID="display-settings" label="Displays Settings…" onPress={() => props.onSettings?.("displays")} />}
      </PageBody>
    </>
  );
}

/** Each choice's glyph: a timer, the sun going down, the moon, Focus's own moon (the schedule's too; never a row). */
const FOCUS_GLYPH: Record<FocusChoice["id"], string> = { hour: glyph("timer"), evening: glyph("sun"), tomorrow: glyph("moon"), off: MOON, schedule: MOON };

export function FocusPage({ props, onBack, now = new Date() }: { props: ControlCenterProps; onBack: () => void; now?: Date }) {
  const { flags } = props;
  const state = useFlags(flags);
  const prefs = useClockPrefs();
  const chosen = focusChosen(state);
  return (
    <>
      <PageHeader
        testID="focus-header"
        title="Focus"
        detail={focusDetail(state, prefs)}
        on={state.dnd}
        onBack={onBack}
        toggle={{ on: state.dnd, onChange: () => flags.toggle("dnd") }}
      />
      <PageBody>
        {focusChoices(now).map((choice) => (
          <PageRow
            key={choice.id}
            testID={`focus-${choice.id}`}
            label={choice.label}
            subtitle={choice.until === null ? null : untilWords(choice.until, prefs)}
            glyph={FOCUS_GLYPH[choice.id]}
            checked={chosen === choice.id}
            onPress={() => chooseFocus(flags, choice.id, new Date())}
          />
        ))}
        <PageNote testID="focus-note">{FOCUS_NOTE}</PageNote>
        {props.onSettings && <PageFoot testID="focus-settings" label="Notifications Settings…" onPress={() => props.onSettings?.("notifications")} />}
      </PageBody>
    </>
  );
}
