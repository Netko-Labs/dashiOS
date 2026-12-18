/**
 * The notification area (round five, frames 1, 2 and 10; the Notifications board): down the right of the
 * screen, no panel behind it, every card paper. Its header ("Notifications", the Focus chip, Clear all), live
 * items (the holder floods, one on standby, the rest fold), then notifications by app (at most three groups,
 * then "9 more" with the apps it holds), how long they are kept, then the person's widgets, and "Edit widgets".
 */

import { Button, Frosted, glyphs, moreMenuOrigin, SPACE } from "@dashi/ui";
import { View } from "@mirinjs/metal";
import { useState } from "react";
import { KeyCatcher } from "../overlay.tsx";
import { useMinuteClock } from "../shared/time/index.ts";
import {
  COLUMN_WIDTH,
  EditKeys,
  type EditSession,
  EditWidgets,
  GalleryPanel,
  LiveCards,
  type Placement,
  useEditSession,
  usePlacements,
  useWidgetEnvFor,
  WidgetColumn,
  WidgetEnvProvider,
  type WidgetHub,
} from "../widgets/index.ts";
import { AREA, AREA_GLOW, COLUMN_RIGHT } from "./lib/area.ts";
import { AreaFoot, AreaHeader, AreaNotes } from "./lib/area-notes.tsx";
import { ActionsMore } from "./lib/more.tsx";
import { type AreaPlace, areaBottom, galleryPlace } from "./lib/place.ts";

export interface NotificationAreaProps extends AreaPlace {
  hub: WidgetHub | null;
  /** What a press on a widget opens; the area closes first. */
  openerOf?: (placement: Placement) => (() => void) | null;
  /** It opens with its widgets in edit (the desktop menu's Edit Widgets). */
  startEditing?: boolean;
}

export function NotificationArea({
  store,
  onClose,
  onEscape = onClose,
  dockInset,
  screenWidth = null,
  hub,
  openerOf,
  startEditing = false,
}: NotificationAreaProps) {
  const [editing, setEditing] = useState(startEditing);
  // A note's More menu, open: drawn over the list, which would clip it.
  const [more, setMore] = useState<{ id: number; x: number; y: number } | null>(null);
  const now = useMinuteClock().getTime();
  const placements = usePlacements(hub);
  const session = useEditSession(hub, placements, () => done());
  const done = () => {
    setEditing(false);
    session.gallery.close();
  };
  const env = useWidgetEnvFor(hub, {
    locked: false,
    placements,
    open: ({ run }) => {
      onClose();
      run();
    },
  });
  return (
    <>
      {editing ? <EditKeys session={session} /> : <KeyCatcher onKey={(key) => key === "Escape" && (more ? setMore(null) : onEscape())} />}
      <WidgetEnvProvider value={env}>
        <View
          occlude
          testID="notification-center"
          style={{ position: "absolute", right: 0, top: 0, bottom: areaBottom(dockInset), width: COLUMN_WIDTH + COLUMN_RIGHT + AREA_GLOW }}
        >
          <View testID="nc-list" style={{ flex: 1, overflow: "scroll" }}>
            {/* The column stands where it always did; the room round it is for a card on air's glow, which the list would clip (CO-12). */}
            <View
              style={{
                flexDirection: "column",
                gap: AREA.gap,
                paddingLeft: AREA_GLOW,
                paddingRight: COLUMN_RIGHT,
                paddingTop: AREA.top + SPACE.xs,
                paddingBottom: SPACE.m,
              }}
            >
              {editing ? (
                <EditWidgets placements={placements} session={session} onDone={done} />
              ) : (
                <>
                  <AreaHeader store={store} />
                  <LiveCards />
                  <AreaNotes store={store} env={env} now={now} onClose={onClose} onActions={(id, button) => setMore({ id, ...moreMenuOrigin(button) })} />
                  <AreaFoot store={store} />
                  <WidgetColumn placements={placements} {...(openerOf ? { openerOf } : {})} />
                  <View style={{ alignItems: "center", paddingTop: SPACE.xxs }}>
                    <Frosted level="regular" style={{ borderRadius: SPACE.page }}>
                      <Button testID="edit-widgets" label="Edit widgets" look="inks" glyph={glyphs.COMPOSE} onPress={() => setEditing(true)} />
                    </Frosted>
                  </View>
                </>
              )}
            </View>
          </View>
        </View>
        {more && !editing ? <ActionsMore store={store} {...more} banner={false} onClose={() => setMore(null)} /> : null}
        {editing && session.gallery.open ? <PlacedGallery placements={placements} session={session} screenWidth={screenWidth} /> : null}
      </WidgetEnvProvider>
    </>
  );
}

/** The widget gallery beside the column, kept on the screen (galleryPlace). */
function PlacedGallery({ placements, session, screenWidth }: { placements: readonly Placement[]; session: EditSession; screenWidth: number | null }) {
  const place = galleryPlace(screenWidth);
  return (
    <View testID="widget-gallery-place" style={{ position: "absolute", right: place.right, top: place.top }}>
      <GalleryPanel placements={placements} session={session} fit={{ width: place.width, list: place.list }} />
    </View>
  );
}
