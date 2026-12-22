/**
 * One notification banner: icon, summary, a short body, and a button for each
 * action beyond `default` (a click anywhere else runs `default`, or just
 * dismisses). Regular glass, 356 wide, radius 18, shadow xl (NO-5, NO-6,
 * D766): its words and small Buttons read the glass (Ristretto's text and
 * sub, the glass control edge: GL-1, D838). Each banner is its own overlay surface, because a
 * Metal host can't resize or move its layer surface yet; `bannerHeight` says
 * how tall to make it so the stack (stack.ts) can place them in their lane.
 */

import { Button, CLOSE, Frosted, GLASS, GLYPH_BUTTON, GlyphButton, OffGlass, pill, SHADOW, SPACE, useSolidTwin } from "@dashios/ui";
import { type Bounds, View } from "@mirinjs/metal";
import { useState } from "react";
import { type NotificationStore, useNotifications } from "../store.ts";
import { ellipsize } from "../text.ts";
import type { Notification, NotificationAction } from "../types.ts";
import { NOTE_CARD, NOTE_PICTURE, NoteCard, NoteTime } from "./card.tsx";
import { appLabel } from "./group.ts";
import { notificationIcon, pictureOf } from "./icon.ts";
import { splitActions } from "./more.ts";
import { offersReply, REPLY, Reply } from "./reply.tsx";

export const BANNER = {
  /** The panel's width (NO-6). */
  width: GLASS.banner.width,
  radius: GLASS.banner.radius,
  /** Between two banners in the lane. */
  gap: GLASS.banner.gap,
  /**
   * Transparent room round the panel for its shadow: at its sides and top, and below it, where xl falls. Not its whole
   * reach (`SHADOW_REACH`): the banners share one namespace at different heights, so no input region can follow each,
   * and a deeper room would take the clicks meant for the banner under it (D1012).
   */
  shadow: SPACE.page,
  shadowTop: SPACE.inset,
  shadowBelow: SPACE.xl,
  bodyLines: 2,
  /** What two lines of the body hold; a longer one is cut with an ellipsis. */
  bodyChars: 88,
  /** What the title's one line holds beside "now", in bold; a longer one is cut with an ellipsis (the host's own cut can clip instead). */
  summaryChars: 34,
} as const;

/** The action buttons (more.tsx `splitActions`): every action but `default`, the click, and `inline-reply`, the reply field; past three, two and More. */
export function buttonsFor(notification: Pick<Notification, "actions">): NotificationAction[] {
  return splitActions(notification).buttons;
}

type Sized = Pick<Notification, "body" | "actions" | "imagePath">;

/** What a banner shows of a notification: with previews hidden, only its app's name and its buttons. */
export function shownOf<T extends Sized & Pick<Notification, "summary" | "appName" | "desktopEntry">>(notification: T, hidden: boolean): T {
  return hidden
    ? {
        ...notification,
        summary: appLabel(notification),
        body: "",
        imagePath: "",
        actions: notification.actions.filter((action) => action.key !== "inline-reply"),
      }
    : notification;
}

/**
 * The panel's height: the card's padding around its icon or its words,
 * whichever is taller. The body always reserves its full two lines: its
 * wrapping isn't known before painting, and a banner that changed height
 * as it was read would have to be rebuilt.
 */
export function bannerHeight(notification: Sized): number {
  const body = notification.body ? NOTE_CARD.textGap + BANNER.bodyLines * NOTE_CARD.bodyLine : 0;
  const words = Math.max(NOTE_CARD.summaryLine + body, pictureOf(notification) ? NOTE_PICTURE.height : 0);
  const buttons = buttonsFor(notification).length > 0 ? NOTE_CARD.actionsGap + NOTE_CARD.actionRow : 0;
  const reply = offersReply(notification) ? NOTE_CARD.actionsGap + REPLY.height : 0;
  return NOTE_CARD.padding * 2 + Math.max(NOTE_CARD.icon, words + buttons + reply);
}

/** The surface's size: the panel with its shadow room. */
export function bannerSurface(notification: Sized): { width: number; height: number } {
  return { width: BANNER.width + BANNER.shadow * 2, height: BANNER.shadowTop + bannerHeight(notification) + BANNER.shadowBelow };
}

/** The banner for notification `id`, following the store while it lives. */
export function Banner({ store, id, onMore }: { store: NotificationStore; id: number; onMore?: (button: Bounds) => void }) {
  const [hovered, setHovered] = useState(false);
  const snapshot = useNotifications(store);
  const found = snapshot.live.find((candidate) => candidate.id === id);
  if (!found) return null;
  const notification = shownOf(found, snapshot.hidePreviews);
  const picture = pictureOf(notification);
  const { buttons, more } = splitActions(notification);
  const press = () => {
    if (!store.invoke(id, "default")) store.dismiss(id);
  };

  return (
    <View style={{ flex: 1, alignItems: "center", paddingTop: BANNER.shadowTop }}>
      <Frosted
        level="regular"
        occlude
        testID="banner"
        style={{ width: BANNER.width, height: bannerHeight(notification), borderRadius: BANNER.radius, shadow: SHADOW.xl }}
        onPress={press}
        onHoverChange={(over) => {
          setHovered(over);
          store.hold(id, over);
        }}
      >
        <NoteCard
          testID="banner-card"
          icon={notificationIcon(notification)}
          quiet={notification.quiet === true}
          title={ellipsize(notification.summary || notification.appName, BANNER.summaryChars)}
          body={ellipsize(notification.body, BANNER.bodyChars)}
          bodyLines={BANNER.bodyLines}
          critical={notification.urgency === "critical"}
          aside={<NoteTime words="now" />}
          picture={picture}
          {...(offersReply(notification)
            ? { reply: <Reply id={id} placeholder={notification.replyPlaceholder} onReply={(text) => store.reply(id, text)} /> }
            : {})}
          {...(buttons.length > 0
            ? {
                actions: [
                  ...buttons.map((action) => (
                    <Button
                      key={action.key}
                      testID={`banner-action:${action.key}`}
                      label={action.label || action.key}
                      size="small"
                      onPress={() => store.invoke(id, action.key)}
                    />
                  )),
                  ...(more.length > 0 && onMore
                    ? [<Button key="more" testID="banner-more" label="More" size="small" menu onPress={(button) => button && onMore(button)} />]
                    : []),
                ],
              }
            : {})}
        />
        {hovered ? <Dismiss onPress={() => store.dismiss(id)} /> : null}
      </Frosted>
    </View>
  );
}

/** Where the hover ✕ sits: over the panel's top-left corner (frost-objects board 18). */
const DISMISS = { at: -SPACE.s } as const;

/** The ✕ under the pointer: a solid disc (regular's twin under the kit's filled ✕), never glass (GL-6, as a tooltip), that dismisses the banner. */
function Dismiss({ onPress }: { onPress: () => void }) {
  return (
    <View
      style={{
        position: "absolute",
        left: DISMISS.at,
        top: DISMISS.at,
        borderRadius: pill(GLYPH_BUTTON.small.target),
        backgroundColor: useSolidTwin("regular"),
        shadow: SHADOW.sm,
      }}
    >
      <OffGlass>
        <GlyphButton testID="banner-dismiss" glyph={CLOSE} label="Dismiss" size="small" filled onPress={onPress} />
      </OffGlass>
    </View>
  );
}
