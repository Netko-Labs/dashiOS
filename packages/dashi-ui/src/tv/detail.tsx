/**
 * One thing on a page of its own on a TV (docs/tv/design.md, "Apps"; decisions.md D1718): its picture beside what it
 * is and who made it, the buttons for what can be done with it, then a few facts and what is said about it. And the
 * question a page asks before it goes ahead, in place of what it showed. The ring is on a button; the app keeps which
 * (`rowMove`).
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { ProgressBar } from "../progress.tsx";
import { loginColors, useType, WEIGHT } from "../theme/index.ts";
import { TvChoices } from "./lib/choices.tsx";
import { DETAIL } from "./lib/measures.ts";
import { useTv } from "./lib/unit.tsx";
import type { TvDetailProps, TvQuestionProps } from "./types.ts";

const COLORS = loginColors("dark");

export function TvDetail(props: TvDetailProps): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const { picture } = tv.detail;
  return (
    <View testID="tv-detail" style={{ flex: 1, flexDirection: "column", gap: space.xl }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.xl }}>
        <View style={{ width: picture, height: picture, alignItems: "center", justifyContent: "center" }}>{props.picture(picture)}</View>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "column", gap: space.s }}>
          <Clipped lines={DETAIL.summary} line={type.field.line}>
            <Text style={{ fontSize: type.field.size, lineHeight: type.field.line, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>{props.summary}</Text>
          </Clipped>
          <Text numberOfLines={1} style={{ fontSize: type.body.size, lineHeight: type.body.line, color: COLORS.muted }}>
            {props.byline}
          </Text>
          <Status {...props} />
        </View>
      </View>
      <TvChoices buttons={props.buttons} at={props.at} colors={COLORS} onPress={props.onPress} />
      <View testID="tv-detail-facts" style={{ flexDirection: "row", gap: space.xl }}>
        {props.facts.slice(0, DETAIL.facts).map((fact) => (
          <View key={fact.label} style={{ flex: 1, minWidth: 0, flexDirection: "column" }}>
            <Text numberOfLines={1} style={{ fontSize: type.body.size, lineHeight: type.body.line, color: COLORS.muted }}>
              {fact.label}
            </Text>
            <Text numberOfLines={1} style={{ fontSize: type.body.size, lineHeight: type.body.line, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>
              {fact.value}
            </Text>
          </View>
        ))}
      </View>
      <Clipped lines={DETAIL.body} line={type.body.line}>
        <Text style={{ fontSize: type.body.size, lineHeight: type.body.line, color: COLORS.muted }}>{props.body.join(" ")}</Text>
      </Clipped>
    </View>
  );
}

/** How it stands, and how far along what is being done to it is. The line keeps its room when it says nothing. */
function Status({ status, progress }: Pick<TvDetailProps, "status" | "progress">): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  return (
    <View
      testID="tv-detail-status"
      style={{ height: type.body.line, flexDirection: "row", alignItems: "center", justifyContent: "flex-start", gap: space.inset }}
    >
      {/* The words take only their own width: the bar follows them, not the row's far end. */}
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: type.body.size, lineHeight: type.body.line, color: COLORS.ink }}>
          {status ?? ""}
        </Text>
      </View>
      {progress === undefined ? null : (
        <ProgressBar testID="tv-detail-progress" value={progress} width={tv.detail.bar} {...(status ? { label: status } : {})} />
      )}
    </View>
  );
}

/** Words kept to `lines` lines: a Text wraps as far as it needs, so what is past them is cut. */
function Clipped({ lines, line, children }: { lines: number; line: number; children: ReactNode }): ReactNode {
  return <View style={{ maxHeight: lines * line, overflow: "hidden" }}>{children}</View>;
}

export function TvQuestion({ question, lines, buttons, at, onPress }: TvQuestionProps): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  return (
    <View testID="tv-question-page" style={{ flex: 1, flexDirection: "column", alignItems: "center", justifyContent: "center", gap: space.xl }}>
      <View style={{ width: tv.detail.question, flexDirection: "column", alignItems: "center", gap: space.inset }}>
        <Text style={{ fontSize: type.title.size, lineHeight: type.title.line, fontWeight: WEIGHT.semibold, textAlign: "center", color: COLORS.ink }}>
          {question}
        </Text>
        {lines.slice(0, DETAIL.lines).map((words) => (
          <Text key={words} style={{ fontSize: type.body.size, lineHeight: type.body.line, textAlign: "center", color: COLORS.muted }}>
            {words}
          </Text>
        ))}
      </View>
      <TvChoices buttons={buttons} at={at} colors={COLORS} onPress={onPress} />
    </View>
  );
}
