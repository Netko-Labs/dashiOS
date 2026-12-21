/**
 * The trust card: the first thing on an app's or an applet's page, above the
 * screenshots, and the body of the Get… sheet. Four facts in plain words:
 * who made it (and who vouches for that), what it can reach, what changed in
 * its newest version, and how many people use it (trust-words.ts says them).
 */

import { MoreButton, RADIUS, SPACE, TYPE, useColors, useSurface, WEIGHT } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { ReviewedSeal, VerifiedMark } from "./marks.tsx";
import type { TrustFacts } from "./trust-words.ts";

const SHOWN_NOTES = 2;

/** A fact's first line, its label's and its value's alike, so the two share a baseline whatever their size. */
const FACT_LINE = TYPE.body.line;

function Fact({ label, children, testID, last }: { label: string; children: ReactNode; testID: string; last?: boolean }) {
  const colors = useColors();
  return (
    <View
      testID={testID}
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: SPACE.inset,
        paddingHorizontal: SPACE.button,
        paddingVertical: SPACE.gap,
        ...(last ? {} : { borderBottomWidth: 1, borderColor: colors.separator }),
      }}
    >
      <View style={{ width: 108, flexShrink: 0 }}>
        <Text style={{ fontSize: TYPE.secondary.size, color: colors.textMuted, lineHeight: FACT_LINE }}>{label}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, flexDirection: "column", gap: SPACE.xxs }}>{children}</View>
    </View>
  );
}

/**
 * Bulleted lines; `strong` ones (broad access) in ink and bold. The one list
 * Software draws (the trust card, the Get sheet, an applet's Allowed): an
 * indented dot, 17 of leading, 4 between items, wherever it sits.
 */
export function ReachLines({ lines, strong = [] }: { lines: readonly string[]; strong?: readonly string[] }) {
  const colors = useColors();
  return (
    <View style={{ flexShrink: 0, flexDirection: "column", gap: SPACE.xs }}>
      {lines.map((line) => (
        <View key={line} style={{ flexDirection: "row", gap: SPACE.s, alignItems: "flex-start" }}>
          <Text style={{ fontSize: TYPE.body.size, color: colors.textMuted, lineHeight: TYPE.body.line }}>•</Text>
          <View style={{ flexShrink: 1 }}>
            <Text
              style={{
                fontSize: TYPE.body.size,
                color: colors.text,
                lineHeight: TYPE.body.line,
                ...(strong.includes(line) ? { fontWeight: WEIGHT.semibold } : {}),
              }}
            >
              {line}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function Notes({ notes }: { notes: readonly string[] }) {
  const colors = useColors();
  const [all, setAll] = useState(false);
  const shown = all ? notes : notes.slice(0, SHOWN_NOTES);
  return (
    <>
      {shown.map((note, index) => (
        // Paragraphs never reorder.
        <Text key={index} style={{ fontSize: TYPE.body.size, color: colors.text, lineHeight: TYPE.body.line }}>
          {note}
        </Text>
      ))}
      {notes.length > SHOWN_NOTES && <MoreButton testID="trust:more-notes" open={all} onPress={() => setAll((now) => !now)} />}
    </>
  );
}

/** Who made it, the mark that vouches for that, and its signature. */
function Maker({ facts }: { facts: TrustFacts }) {
  const colors = useColors();
  return (
    <>
      <Text style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.semibold, color: colors.text, lineHeight: FACT_LINE }}>{facts.maker.name}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.xs }}>
        {facts.maker.mark === "verified" && <VerifiedMark size={TYPE.secondary.size} />}
        {facts.maker.mark === "reviewed" && <ReviewedSeal size={TYPE.secondary.size} />}
        <Text style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>{facts.maker.line}</Text>
      </View>
      {facts.signed !== null && <Text style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>{facts.signed}</Text>}
    </>
  );
}

export function TrustCard({ facts, strong = [] }: { facts: TrustFacts; strong?: readonly string[] }) {
  const colors = useColors();
  const surface = useSurface();
  const rows: Array<{ key: string; label: string; body: ReactNode }> = [
    { key: "maker", label: "Made by", body: <Maker facts={facts} /> },
    {
      key: "reach",
      label: "It can",
      body: !facts.reach.known ? (
        <Text style={{ fontSize: TYPE.body.size, color: colors.textMuted, lineHeight: FACT_LINE }}>Flathub doesn’t say what it can reach.</Text>
      ) : (
        <>
          {facts.reach.lines.length === 0 ? (
            <Text style={{ fontSize: TYPE.body.size, color: colors.text, lineHeight: FACT_LINE }}>Nothing beyond its own window</Text>
          ) : (
            <ReachLines lines={facts.reach.lines} strong={strong} />
          )}
          {facts.reach.cannot !== null && (
            <Text style={{ fontSize: TYPE.secondary.size, color: colors.textMuted, lineHeight: TYPE.secondary.line }}>{facts.reach.cannot}</Text>
          )}
        </>
      ),
    },
  ];
  if (facts.changed !== null) {
    const { heading, notes } = facts.changed;
    rows.push({
      key: "changed",
      label: "What’s new",
      body: (
        <>
          {heading !== "" && <Text style={{ fontSize: TYPE.secondary.size, color: colors.textMuted, lineHeight: FACT_LINE }}>{heading}</Text>}
          {notes.length === 0 ? (
            <Text style={{ fontSize: TYPE.body.size, color: colors.textMuted, lineHeight: FACT_LINE }}>No notes for this version.</Text>
          ) : (
            <Notes notes={notes} />
          )}
        </>
      ),
    });
  }
  if (facts.users !== null)
    rows.push({
      key: "users",
      label: "Used by",
      body: <Text style={{ fontSize: TYPE.body.size, color: colors.text, lineHeight: FACT_LINE }}>{facts.users}</Text>,
    });
  return (
    <View
      testID="trust-card"
      style={{
        flexShrink: 0,
        flexDirection: "column",
        borderRadius: RADIUS.card,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: colors.separator,
      }}
    >
      {rows.map((row, index) => (
        <Fact key={row.key} testID={`trust:${row.key}`} label={row.label} last={index === rows.length - 1}>
          {row.body}
        </Fact>
      ))}
    </View>
  );
}
