/**
 * A question that takes a PIN or a password, over a whole TV (docs/signin.md, "With a remote"; decisions.md D1712): an
 * administrator's prompt, and choosing a PIN. The same keys as the login screen's; Back with nothing typed cancels.
 */

import { Image, Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { LOCK } from "../glyphs.ts";
import { Appearance, loginColors, pill, useType, WEIGHT } from "../theme/index.ts";
import { tvPoint } from "./lib/measures.ts";
import { EntryPanel, useEntry } from "./lib/panel.tsx";
import { TvPoints, useTv } from "./lib/unit.tsx";
import type { TvPromptProps } from "./types.ts";

const COLORS = loginColors("dark");

export function TvPrompt(props: TvPromptProps): ReactNode {
  const { value, ways, busy, onChangeText, onSubmit, onCancel } = props;
  const { entry, onKey, onPress } = useEntry({ value, ways, busy, onChangeText, onSubmit, onLeave: onCancel });
  return (
    <Appearance dark>
      <TvPoints unit={tvPoint(props.size)} textSize={props.textSize}>
        <View testID="tv-prompt" onWindowKeyDown={onKey} style={{ flex: 1, backgroundColor: COLORS.onInk }}>
          {props.print ? (
            <View style={{ position: "absolute", left: 0, top: 0 }}>
              <Image source={props.print} resizeMode="cover" style={props.size} />
            </View>
          ) : null}
          <View style={{ flex: 1, backgroundColor: COLORS.ground }}>
            <EntryPanel
              head={<Question question={props.question} about={props.about} />}
              entry={entry}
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

function Question({ question, about }: { question: string; about: string }): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  return (
    <View style={{ width: tv.signing.width, flexDirection: "column", alignItems: "center", gap: space.inset }}>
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
      <View testID="tv-question">
        <Text style={{ fontSize: type.title.size, lineHeight: type.title.line, fontWeight: WEIGHT.semibold, textAlign: "center", color: COLORS.ink }}>
          {question}
        </Text>
      </View>
      <Text style={{ fontSize: type.heading.size, lineHeight: type.heading.line, textAlign: "center", color: COLORS.muted }}>{about}</Text>
    </View>
  );
}
