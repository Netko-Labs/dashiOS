/**
 * A question that takes a PIN or a password, over a whole TV (docs/signin.md, "With a remote"; decisions.md D1712): an
 * administrator's prompt, and choosing a PIN. The same keys as the login screen's; Back with nothing typed cancels.
 * Clear over the wallpaper, which the compositor draws under it in place of the app it covers (IPC `curtain`).
 */

import { Svg, Text, View, type WindowKeyInfo } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { LOCK } from "../glyphs.ts";
import { Appearance, loginColors, pill, useType, WEIGHT } from "../theme/index.ts";
import type { EntryState } from "./lib/entry.ts";
import { tvKeyOf } from "./lib/key-of.ts";
import { Matches, matchesKey } from "./lib/matches.tsx";
import { tvPoint } from "./lib/measures.ts";
import { EntryPanel, useEntry } from "./lib/panel.tsx";
import { TvPoints, useTv } from "./lib/unit.tsx";
import type { TvPromptProps } from "./types.ts";

const COLORS = loginColors("dark");

export function TvPrompt(props: TvPromptProps): ReactNode {
  const { value, ways, busy, onChangeText, onSubmit, onCancel, matches } = props;
  const { entry, onKey: onEntryKey, onPress } = useEntry({ value, ways, busy, onChangeText, onSubmit, onLeave: onCancel });
  const [among, setAmong] = useState<number | null>(null);
  const count = matches?.items.length ?? 0;
  const onKey = (info: WindowKeyInfo): void => {
    const step = matchesKey(among, tvKeyOf(info), count, entry);
    setAmong(step.at);
    if (step.chosen !== undefined) matches?.onChoose(step.chosen);
    if (step.passed) onEntryKey(info);
  };
  // One ring: among the matches, none on the keys.
  const shown: EntryState = among !== null && entry.by === "password" ? { by: "password", keys: { ...entry.keys, row: -1 } } : entry;
  return (
    <Appearance dark>
      <TvPoints unit={tvPoint(props.size)} textSize={props.textSize}>
        {/* The wash twice, as under the login's keys: a bright print gets between the words. */}
        <View testID="tv-prompt" onWindowKeyDown={onKey} style={{ flex: 1, backgroundColor: COLORS.ground }}>
          <View style={{ flex: 1, backgroundColor: COLORS.ground }}>
            <EntryPanel
              head={<Question question={props.question} about={props.about} secure={props.secure} />}
              below={matches && count > 0 ? <Matches matches={matches} at={among === null ? null : Math.min(among, count - 1)} colors={COLORS} /> : null}
              entry={shown}
              ways={ways}
              value={value}
              placeholder={props.placeholder}
              secure={props.secure}
              hint={props.hint(entry.by)}
              error={props.error}
              submit="OK"
              colors={COLORS}
              onPress={onPress}
            />
          </View>
        </View>
      </TvPoints>
    </Appearance>
  );
}

/** The question, under a lock when what it takes is secret (a PIN, a password); a city needs none. */
function Question({ question, about, secure }: { question: string; about: string; secure: boolean }): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  return (
    <View style={{ width: tv.signing.width, flexDirection: "column", alignItems: "center", gap: space.inset }}>
      {secure ? <Lock /> : null}
      <View testID="tv-question">
        <Text style={{ fontSize: type.title.size, lineHeight: type.title.line, fontWeight: WEIGHT.semibold, textAlign: "center", color: COLORS.ink }}>
          {question}
        </Text>
      </View>
      <Text style={{ fontSize: type.heading.size, lineHeight: type.heading.line, textAlign: "center", color: COLORS.muted }}>{about}</Text>
    </View>
  );
}

function Lock(): ReactNode {
  const { tv } = useTv();
  return (
    <View
      style={{
        width: tv.person,
        height: tv.person,
        borderRadius: pill(tv.person),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: COLORS.button,
      }}
    >
      <Svg markup={LOCK} size={tv.tile.glyph} color={COLORS.ink} />
    </View>
  );
}
