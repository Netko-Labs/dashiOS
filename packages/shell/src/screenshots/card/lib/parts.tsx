/**
 * The capture card's parts (card.tsx): the cards peeking out behind, and the
 * front card with its picture, its line, its one row of actions, its time
 * bar and the count.
 */

import { Button, Frosted, GlyphButton, pill, RADIUS, SPACE, TYPE, useColors, WEIGHT } from "@dashios/ui";
import { Image, Text, View } from "@mirinjs/metal";
import { savedLine } from "./folders.ts";
import { BAR_HEIGHT, CARD_GAP, CARD_PAD, CARD_RADIUS, CARD_WIDTH, LINE_HEIGHT, PEEK_INSET, PEEK_STEP, PICTURE_WIDTH, ROW_HEIGHT } from "./layout.ts";
import type { Shot } from "./stack.ts";
import { type CardActions, type CardState, folderOf } from "./types.ts";

const TRASH =
  '<svg viewBox="0 0 16 16" fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 4.2h10.4M6.2 4.2V2.8h3.6v1.4M4 4.2l.6 9h6.8l.6-9" stroke-width="1.4"/><path d="M6.6 6.6v4.4M9.4 6.6v4.4" stroke-width="1.3"/></svg>';
/** The count's disc. */
const COUNT = 20;

/** The cards behind the front one, the deepest first; a press brings one forward. */
export function Peeks({ peeks, height, onForward }: { peeks: readonly Shot[]; height: number; onForward: (shot: Shot) => void }) {
  return (
    <>
      {peeks
        .map((shot, index) => ({ shot, depth: index + 1 }))
        .reverse()
        .map(({ shot, depth }) => (
          <Frosted
            key={shot.id}
            level="regular"
            testID={`capture-card:peek:${depth}`}
            onPress={() => onForward(shot)}
            style={{
              position: "absolute",
              left: depth * PEEK_INSET,
              right: depth * PEEK_INSET,
              top: (peeks.length - depth) * PEEK_STEP,
              height,
              borderRadius: CARD_RADIUS,
            }}
          />
        ))}
    </>
  );
}

/** The front card: the picture (a press opens it in Preview, a drag carries the file out), the line, the row, the bar, the count. */
export function FrontCard({
  state,
  actions,
  front,
  picture,
  height,
}: {
  state: CardState;
  actions: CardActions;
  front: Shot;
  picture: number;
  height: number;
}) {
  const colors = useColors();
  return (
    <Frosted
      level="regular"
      style={{ position: "absolute", left: 0, right: 0, bottom: 0, height, borderRadius: CARD_RADIUS, padding: CARD_PAD, gap: CARD_GAP }}
    >
      <View
        testID="capture-card:picture"
        accessibilityLabel="Open in Preview"
        onPress={() => actions.open(front)}
        dragFiles={{ paths: [front.path], icon: front.path, iconSize: 96 }}
        onDragEnd={({ dropped }) => actions.dragEnded(front, dropped)}
        style={{ width: PICTURE_WIDTH, height: picture, borderRadius: RADIUS.check * 2, overflow: "hidden", backgroundColor: colors.track }}
      >
        <Image source={front.path} resizeMode="contain" style={{ width: PICTURE_WIDTH, height: picture }} />
      </View>
      <View testID="capture-card:line" style={{ height: LINE_HEIGHT, justifyContent: "center" }}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>
          {savedLine(folderOf(front.path), state.standard, state.home, front.copied)}
        </Text>
      </View>
      <ActionRow state={state} actions={actions} front={front} />
      <View style={{ position: "absolute", left: CARD_RADIUS, right: CARD_RADIUS, bottom: 0, height: BAR_HEIGHT }}>
        <View
          testID="capture-card:time"
          style={{ width: (CARD_WIDTH - 2 * CARD_RADIUS) * state.left, height: BAR_HEIGHT, backgroundColor: colors.textMuted }}
        />
      </View>
      {state.shots.length > 1 ? <Count count={state.shots.length} /> : null}
    </Frosted>
  );
}

/** One row, every action in sight: Copy goes ahead, Save to ▾, Save all N with a stack, room, then Delete in red. */
function ActionRow({ state, actions, front }: { state: CardState; actions: CardActions; front: Shot }) {
  const count = state.shots.length;
  return (
    <View style={{ height: ROW_HEIGHT, flexDirection: "row", alignItems: "center" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s }}>
        <Button testID="capture-card:copy" label="Copy" primary size="small" onPress={() => actions.copy(front)} />
        <Button testID="capture-card:save-to" label="Save to ▾" size="small" onPress={() => actions.menu(state.menu === "one" ? null : "one")} />
        {count > 1 ? (
          <Button testID="capture-card:save-all" label={`Save all ${count}`} size="small" onPress={() => actions.menu(state.menu === "all" ? null : "all")} />
        ) : null}
      </View>
      {/* Room for the next round's actions (Pin, Mark up); Delete keeps to the right edge. */}
      <View style={{ flex: 1 }} />
      <GlyphButton testID="capture-card:delete" label="Delete" glyph={TRASH} size="large" danger onPress={() => actions.trash(front)} />
    </View>
  );
}

/** How many captures the stack holds, on a disc in the primary. */
function Count({ count }: { count: number }) {
  const colors = useColors();
  return (
    <View
      testID="capture-card:count"
      style={{
        position: "absolute",
        right: -SPACE.xs,
        top: -SPACE.xs,
        minWidth: COUNT,
        height: COUNT,
        borderRadius: pill(COUNT),
        paddingHorizontal: SPACE.xs,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.primary,
      }}
    >
      <Text style={{ fontSize: TYPE.caption.size, fontWeight: WEIGHT.semibold, color: colors.onPrimary }}>{String(count)}</Text>
    </View>
  );
}
