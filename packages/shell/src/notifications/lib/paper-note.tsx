/**
 * A notification in the area, printed as paper (round five, frame 1): the
 * app's symbolic glyph in its colour (IC-7, D1006), its name in small capitals, the time (or "+2" when its group
 * holds more), the title, the body, and its actions as the kit's Buttons in
 * the inks look. The measures are the one card's (NO-1, card.tsx); its
 * paper and corner are a widget's (CO-11).
 * A group of several shows two hairline edges under it; a press on "+n"
 * opens the rest. The card is paper glass (NO-5, D766), no shadow at rest;
 * the peeking edges are paper's solid twin, so a group is one glass layer (GL-2).
 */

import { Button, CLOSE, GlyphButton, RADIUS, SPACE, useSolidTwin } from "@dashios/ui";
import { type Bounds, View } from "@mirinjs/metal";
import { useMemo, useState } from "react";
import { Card, cardColours, Lab, Meta, Title, type WidgetEnv, Words } from "../../widgets/index.ts";
import { ellipsize } from "../text.ts";
import type { HistoryEntry } from "../types.ts";
import { NOTE_CARD, NOTE_PICTURE, NoteGlyph, NoteThumb } from "./card.tsx";
import { appLabel, relativeTime } from "./group.ts";
import { notificationIcon, pictureOf } from "./icon.ts";
import { splitActions } from "./more.ts";
import { offersReply, Reply } from "./reply.tsx";

/** The note's width in the area's column. */
const PAPER_NOTE = { width: 356 } as const;

export interface PaperNoteProps {
  entry: HistoryEntry;
  env: WidgetEnv;
  /** How many more its group holds (0: none). */
  more: number;
  now: number;
  /** Its words are hidden (Settings' "Show what a notification says"): only its app's name shows. */
  hidden: boolean;
  onOpen?: () => void;
  onAction: (key: string) => void;
  onReply: (text: string) => void;
  onMore?: () => void;
  /** More, past three actions (more.tsx): its menu hangs from the button at `button`. */
  onActions?: (button: Bounds) => void;
  /** The ✕: this notification, or with `more` its whole group. */
  onDismiss: () => void;
}

export function PaperNote({ entry, env, more, now, hidden, onOpen, onAction, onActions, onReply, onMore, onDismiss }: PaperNoteProps) {
  const [hovered, setHovered] = useState(false);
  const icon = useMemo(
    () => notificationIcon({ imagePath: "", appIcon: entry.appIcon, desktopEntry: entry.desktopEntry }),
    [entry.appIcon, entry.desktopEntry],
  );
  const look = { colours: env.colours, colour: null, air: false, houseDown: env.tally.houseDown, redact: false };
  const paper = cardColours(look);
  return (
    <View style={{ marginBottom: more > 0 ? SPACE.s : 0 }}>
      {more > 0 ? <GroupEdge id={entry.id} hairline={paper.hairline} /> : null}
      <Card
        look={look}
        width={PAPER_NOTE.width}
        padding={NOTE_CARD.padding}
        testID={`nc-card:${entry.id}`}
        onHoverChange={setHovered}
        {...(onOpen ? { onPress: onOpen } : {})}
      >
        <View style={{ flexDirection: "row", gap: NOTE_CARD.gap }}>
          <NoteGlyph source={icon} quiet={entry.quiet === true} />
          <View style={{ flex: 1, flexDirection: "column" }}>
            <NoteHead entry={entry} more={more} now={now} hovered={hovered} {...(onMore ? { onMore } : {})} onDismiss={onDismiss} />
            <NoteWords entry={entry} hidden={hidden} onAction={onAction} {...(onActions ? { onActions } : {})} onReply={onReply} />
          </View>
        </View>
      </Card>
    </View>
  );
}

/** The note's first line: its app in small capitals, "+2" for its group, and its time, or the ✕ under the pointer. */
function NoteHead({
  entry,
  more,
  now,
  hovered,
  onMore,
  onDismiss,
}: Pick<PaperNoteProps, "entry" | "more" | "now" | "onMore" | "onDismiss"> & { hovered: boolean }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: SPACE.xxs }}>
      <Lab>{entry.appName || "Notification"}</Lab>
      <View style={{ flexDirection: "row", gap: SPACE.s, alignItems: "center" }}>
        {more > 0 ? (
          <View testID={`nc-more:${entry.id}`} {...(onMore ? { onPress: onMore } : {})}>
            <Meta>{`+${more}`}</Meta>
          </View>
        ) : null}
        {hovered ? (
          <GlyphButton
            testID={`nc-dismiss:${entry.id}`}
            glyph={CLOSE}
            label={more > 0 ? `Clear ${appLabel(entry)}` : "Clear"}
            size="small"
            filled
            onPress={onDismiss}
          />
        ) : (
          <Meta>{relativeTime(entry.time, now)}</Meta>
        )}
      </View>
    </View>
  );
}

/** The title and body (beside its picture), its actions, and its reply field. */
function NoteWords({ entry, hidden, onAction, onActions, onReply }: Pick<PaperNoteProps, "entry" | "hidden" | "onAction" | "onActions" | "onReply">) {
  const { buttons: actions, more } = entry.closed ? { buttons: [], more: [] } : splitActions(entry);
  const picture = hidden ? null : pictureOf(entry);
  const words = (
    <View style={{ flex: 1, flexDirection: "column" }}>
      <Title>{ellipsize(hidden ? appLabel(entry) : entry.summary || entry.appName, 40)}</Title>
      {entry.body !== "" && !hidden ? <Words lines={3}>{ellipsize(entry.body, 140)}</Words> : null}
    </View>
  );
  return (
    <>
      {picture ? (
        <View style={{ flexDirection: "row", gap: NOTE_PICTURE.gap, alignItems: "center" }}>
          <NoteThumb source={picture} />
          {words}
        </View>
      ) : (
        words
      )}
      {actions.length > 0 ? (
        <View style={{ flexDirection: "row", gap: SPACE.s, marginTop: NOTE_CARD.actionsGap }}>
          {actions.map((action, i) => (
            <Button
              key={action.key}
              label={action.label || action.key}
              look="inks"
              primary={i === actions.length - 1 && actions.length > 1}
              onPress={() => onAction(action.key)}
              testID={`nc-action:${entry.id}:${action.key}`}
            />
          ))}
          {more.length > 0 && onActions ? (
            <Button label="More" look="inks" menu onPress={(button) => button && onActions(button)} testID={`nc-more-actions:${entry.id}`} />
          ) : null}
        </View>
      ) : null}
      {offersReply(entry) && !entry.closed && !hidden ? (
        <View style={{ marginTop: NOTE_CARD.actionsGap }}>
          <Reply id={entry.id} placeholder={entry.replyPlaceholder} onReply={onReply} />
        </View>
      ) : null}
    </>
  );
}

/** A group's peeking edge under its newest card: paper's solid twin, so a group is one glass layer (GL-2). */
function GroupEdge({ id, hairline }: { id: number; hairline: string }) {
  return (
    <View
      testID={`nc-peek:${id}`}
      style={{
        position: "absolute",
        left: 10,
        right: 10,
        bottom: -5,
        height: 12,
        borderRadius: RADIUS.card,
        borderWidth: 1,
        borderColor: hairline,
        backgroundColor: useSolidTwin("paper"),
      }}
    />
  );
}
