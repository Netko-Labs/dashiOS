/**
 * What the words typed into a prompt match (a city, for the time zone), under the field (prompt.tsx). Left from the
 * keys' first column goes to them; there Up and Down choose one, Center takes it, and Right or Back go back to the keys.
 */

import { View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import type { LoginColors } from "../../theme/index.ts";
import type { TvPromptProps } from "../types.ts";
import type { EntryState } from "./entry.ts";
import { SettingLine } from "./setting-line.tsx";
import type { TvKey } from "./types.ts";
import { useTv } from "./unit.tsx";

export type TvPromptMatches = NonNullable<TvPromptProps["matches"]>;

/** What a key does with the ring among the matches (`at`) or on the keys (null): where it is after, and one chosen. */
export interface MatchesKey {
  at: number | null;
  chosen?: number;
  /** Not the matches' key: the keys run it. */
  passed?: boolean;
}

export function matchesKey(at: number | null, key: TvKey, count: number, entry: EntryState): MatchesKey {
  if (at === null) {
    const onFirstColumn = entry.by === "password" && entry.keys.column === 0;
    return count > 0 && onFirstColumn && key.kind === "move" && key.direction === "left" ? { at: 0 } : { at, passed: true };
  }
  const here = Math.min(at, count - 1);
  if (here < 0) return { at: null, passed: true };
  if (key.kind === "back" || (key.kind === "move" && key.direction === "right")) return { at: null };
  if (key.kind === "choose") return { at: here, chosen: here };
  if (key.kind === "move" && (key.direction === "up" || key.direction === "down"))
    return { at: Math.max(0, Math.min(count - 1, here + (key.direction === "up" ? -1 : 1))) };
  // Typing still types with the ring here; Left at the edge stays.
  return key.kind === "move" ? { at: here } : { at: here, passed: true };
}

export function Matches({ matches, at, colors }: { matches: TvPromptMatches; at: number | null; colors: LoginColors }): ReactNode {
  const { tv } = useTv();
  return (
    <View testID="tv-matches" style={{ width: tv.signing.width, flexDirection: "column", gap: tv.line.gap }}>
      {matches.items.map((item, index) => (
        <SettingLine
          key={`${index}-${item.title}`}
          setting={{ id: `match-${index}`, name: item.title, note: item.detail, words: item.trailing, acts: true, opens: true }}
          lit={at === index}
          colors={colors}
          onPress={() => matches.onChoose(index)}
        />
      ))}
    </View>
  );
}
