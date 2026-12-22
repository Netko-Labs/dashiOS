/**
 * The notifications in the area (Notifications board, D1573): a header with "Notifications", the Focus chip that
 * shows and turns Focus, and Clear all; the notes by app (at most three groups, then "n more"), each with a ✕ and
 * each group with one; and at the foot, how long the list keeps them.
 */

import { Button, CLOSE, Frosted, GlyphButton, RADIUS, SPACE, TYPE, useColors, WEIGHT } from "@dashios/ui";
import { type Bounds, Text, View } from "@mirinjs/metal";
import { useMemo, useState } from "react";
import { controlFlags, useFlags } from "../../shared/control-center/index.ts";
import { Btn, Card, COLUMN_WIDTH, type WidgetEnv, Words } from "../../widgets/index.ts";
import { type NotificationStore, useNotifications } from "../store.ts";
import type { HistoryEntry } from "../types.ts";
import { foldGroups } from "./ceiling.ts";
import { groupByApp, type NotificationGroup } from "./group.ts";
import { PaperNote } from "./paper-note.tsx";

/** The header's title: the board's 15, TY-1's heading. */
const AREA_HEAD = { title: TYPE.heading.size, gap: SPACE.s } as const;
/** The "n more" line's height. */
const MORE_LINE = 38;

/** "Notifications", the Focus chip and Clear all. */
export function AreaHeader({ store }: { store: NotificationStore }) {
  const { history } = useNotifications(store);
  const flags = controlFlags();
  const { dnd } = useFlags(flags);
  const colors = useColors();
  return (
    <Frosted
      level="regular"
      testID="nc-header"
      style={{ flexDirection: "row", alignItems: "center", gap: AREA_HEAD.gap, padding: SPACE.xs, paddingLeft: SPACE.button, borderRadius: RADIUS.inkCard }}
    >
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: AREA_HEAD.title, fontWeight: WEIGHT.semibold, color: colors.text }}>
          Notifications
        </Text>
      </View>
      <Button
        testID="nc-focus"
        label="Focus"
        look="inks"
        size="small"
        primary={dnd}
        onPress={() => flags.toggle("dnd")}
        accessibilityLabel={dnd ? "Focus is on" : "Focus is off"}
      />
      {history.length > 0 ? <Button testID="nc-clear-all" label="Clear all" look="inks" size="small" onPress={() => store.remove()} /> : null}
    </Frosted>
  );
}

/** How long the list keeps notifications, under them. */
export function AreaFoot({ store }: { store: NotificationStore }) {
  const { history } = useNotifications(store);
  const colors = useColors();
  if (history.length === 0) return null;
  return (
    <Frosted
      level="regular"
      testID="nc-foot"
      style={{ alignSelf: "center", paddingHorizontal: SPACE.m, paddingVertical: SPACE.s, borderRadius: RADIUS.inkCard }}
    >
      <Text style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>Older notifications are kept for 7 days</Text>
    </Frosted>
  );
}

/** The notifications, by app: at most three groups, then "n more" with the apps it holds. */
export function AreaNotes({
  store,
  env,
  now,
  onClose,
  onActions,
}: {
  store: NotificationStore;
  env: WidgetEnv;
  now: number;
  onClose: () => void;
  /** A note's More (more.tsx): its menu hangs from the button at `button`. */
  onActions: (id: number, button: Bounds) => void;
}) {
  const { history, hidePreviews } = useNotifications(store);
  const groups = useMemo(() => groupByApp(history), [history]);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const folded = foldGroups(groups, all);
  const activate = (entry: HistoryEntry) => {
    onClose();
    void store.activate(entry.id).then((ran) => {
      if (!ran) store.remove([entry.id]);
    });
  };
  const toggle = (key: string, on: boolean) => setOpen(new Set(on ? [...open, key] : [...open].filter((each) => each !== key)));
  const clear = (group: NotificationGroup) => store.remove(group.entries.map((entry) => entry.id));
  return (
    <>
      {folded.shown.map((group) => {
        const expanded = open.has(group.key) && group.entries.length > 1;
        const [latest, ...older] = group.entries as [HistoryEntry, ...HistoryEntry[]];
        const notes = (expanded ? group.entries : [latest]).map((entry) => (
          <PaperNote
            key={entry.id}
            entry={entry}
            env={env}
            now={now}
            hidden={hidePreviews}
            more={expanded ? 0 : older.length}
            {...(entry.actions.some((action) => action.key === "default") ? { onOpen: () => activate(entry) } : {})}
            onAction={(key) => store.invoke(entry.id, key)}
            onActions={(button) => onActions(entry.id, button)}
            onReply={(text) => store.reply(entry.id, text)}
            onMore={() => toggle(group.key, true)}
            onDismiss={() => (expanded || older.length === 0 ? store.remove([entry.id]) : clear(group))}
          />
        ));
        return expanded
          ? [<GroupHead key={`head:${group.key}`} group={group} onLess={() => toggle(group.key, false)} onClear={() => clear(group)} />, ...notes]
          : notes;
      })}
      {folded.more ? (
        <Card
          look={{ colours: env.colours, colour: null, air: false, houseDown: env.tally.houseDown, redact: false }}
          width={COLUMN_WIDTH}
          height={MORE_LINE}
          compact
          padding={0}
          testID="nc-show-all"
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.gap, flex: 1, paddingLeft: SPACE.button, paddingRight: SPACE.m }}>
            <Words ink>{`${folded.more.count} more`}</Words>
            <Words max={26}>{folded.more.apps.join(", ")}</Words>
            <View style={{ flex: 1 }} />
            <Btn label="Show all" onPress={() => setAll(true)} testID="nc-all" />
          </View>
        </Card>
      ) : null}
    </>
  );
}

/** An open group's line: its app, Show less, and the ✕ that clears it. */
function GroupHead({ group, onLess, onClear }: { group: NotificationGroup; onLess: () => void; onClear: () => void }) {
  return (
    <View testID={`nc-group:${group.key}`} style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, paddingHorizontal: SPACE.xs }}>
      <View style={{ flex: 1 }}>
        <GroupName name={group.name} />
      </View>
      <Button label="Show less" look="inks" size="small" onPress={onLess} testID={`nc-less:${group.key}`} />
      <GlyphButton testID={`nc-clear-group:${group.key}`} glyph={CLOSE} label={`Clear ${group.name}`} size="small" filled onPress={onClear} />
    </View>
  );
}

/** An open group's app, as a note's head names it: small capitals. */
function GroupName({ name }: { name: string }) {
  const colors = useColors();
  return (
    <Text numberOfLines={1} style={{ fontSize: TYPE.caption.size, fontWeight: WEIGHT.semibold, color: colors.text }}>
      {name.toUpperCase()}
    </Text>
  );
}
