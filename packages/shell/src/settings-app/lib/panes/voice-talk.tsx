/**
 * Settings › Voice's rows for talking to Dashi (voice.tsx; decisions.md
 * D147, D150): whether the microphone opens again after Dashi speaks.
 * ("Ask before every step" went with plans, decisions.md D261.)
 * They read and write settings.json `voice`, which the voice loop and the
 * assistant follow live. Only the person's own press changes them.
 */

import { Group } from "../../../shared/cards/index.ts";
import { SPARK } from "../../../shared/settings/index.ts";
import { useSettings } from "../../hooks.ts";
import type { SettingsStore } from "../../store.ts";
import { Slider, Switch } from "../../ui.tsx";
import { ONLY_YOU, type PersonOnly } from "../person-only.ts";
import { Setting } from "../setting.tsx";

export function TalkRows({ settings, guard }: { settings: SettingsStore; guard: PersonOnly }) {
  const chosen = useSettings(settings).data.voice;
  const refused = (id: string) => (guard.refused === id ? { detail: ONLY_YOU } : {});
  return (
    <Group testID="voice-talk">
      <Setting id="voice/listen-again" testID="voice-listen-again" {...refused("voice/listen-again")}>
        <Switch
          testID="voice-listen-again-switch"
          on={chosen.listenAgain !== false}
          onChange={(next) => guard.mine("voice/listen-again", () => settings.patch("voice", { listenAgain: next ? undefined : false }))}
        />
      </Setting>
      <Setting id="voice/glow" testID="voice-glow" {...refused("voice/glow")}>
        <Slider
          testID="voice-glow-slider"
          glyph={SPARK}
          range={{ min: 15, max: 130, step: 5 }}
          format={(value) => `${value}%`}
          value={chosen.glow ?? 95}
          onCommit={(value) => guard.mine("voice/glow", () => settings.patch("voice", { glow: value === 95 ? undefined : value }))}
        />
      </Setting>
      <Setting id="voice/large-captions" testID="voice-large-captions" {...refused("voice/large-captions")}>
        <Switch
          testID="voice-large-captions-switch"
          on={chosen.largeCaptions === true}
          onChange={(value) => guard.mine("voice/large-captions", () => settings.patch("voice", { largeCaptions: value || undefined }))}
        />
      </Setting>
    </Group>
  );
}
