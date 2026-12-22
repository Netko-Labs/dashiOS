/**
 * An app in a list, as a card holding the one row (item-row.tsx): its icon,
 * name, a line about it, who made it, and its action; a click (or Return) on
 * its words opens its page. A card is an item of the grid's list (content,
 * not a control: CO-9's rows), not a button. Cards sit in a grid that
 * fits its width (1 column below 600 px, so a narrow window keeps every
 * card's words; 2 below 900, 3 below 1300, then 4), one Tab
 * stop whose arrows move from card to card. Each card follows its own app's
 * state, so a progress tick redraws one card, not the grid.
 */

import { RADIUS, SPACE, useColors, useSurface } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { useState } from "react";
import type { AppSummary } from "../../../src/shared/software/index.ts";
import { StateChip } from "./chip.tsx";
import { useAppState } from "./hooks.ts";
import { ItemRow, ROW, Whole } from "./item-row.tsx";
import { VerifiedMark } from "./marks.tsx";
import { appChip } from "./model.ts";
import { AppIcon, useActions } from "./parts.tsx";
import { useServices } from "./services.ts";
import { askReasons, isProprietary } from "./trust-words.ts";

/** How many columns a grid `width` px wide holds. */
export function columnsFor(width: number): number {
  if (width < 600) return 1;
  if (width < 900) return 2;
  if (width < 1300) return 3;
  return 4;
}

export function AppCard({ app }: { app: AppSummary }) {
  const colors = useColors();
  const surface = useSurface();
  const actions = useActions();
  const state = useAppState(app.id);
  const { catalog } = useServices();
  // Get… when its page's Get asks first: closed code is in the list's answer; far reach is known once its page was read.
  const read = catalog.detailsRead(app.id);
  const asks = isProprietary(app.license) || (read !== null && askReasons(read).length > 0);
  return (
    <View
      testID={`card-frame:${app.id}`}
      accessibilityRole="listitem"
      style={{
        minWidth: 0,
        borderRadius: RADIUS.card,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: colors.separator,
        hoverBackgroundColor: colors.tileHover,
      }}
    >
      <ItemRow
        testID={`card-row:${app.id}`}
        openTestID={`card:${app.id}`}
        onOpen={() => actions.openApp(app.id)}
        icon={<AppIcon url={app.icon} name={app.name} size={ROW.icon} />}
        name={app.name}
        badges={
          app.verified ? (
            <Whole>
              <VerifiedMark size={ROW.mark} />
            </Whole>
          ) : null
        }
        summary={app.summary || null}
        line={app.developer}
        action={
          <StateChip
            chip={appChip(state, asks)}
            testID={`pill:${app.id}`}
            onPress={() =>
              state.kind === "get"
                ? actions.install(app.id, app.name)
                : state.kind === "open"
                  ? actions.launch(app.id)
                  : state.kind === "update"
                    ? actions.update(state.installed, app.name)
                    : undefined
            }
            onCancel={state.kind === "busy" ? () => actions.cancel(state.operation.key) : undefined}
          />
        }
      />
    </View>
  );
}

/** Cards in a grid as wide as its room allows; `columns` fixes the count. */
export function CardGrid({ apps, columns }: { apps: readonly AppSummary[]; columns?: number }) {
  const [width, setWidth] = useState(800);
  const count = columns ?? columnsFor(width);
  return (
    <View
      testID="card-grid"
      focusGroup
      accessibilityRole="list"
      onLayout={(bounds) => setWidth(bounds.width)}
      style={{ display: "grid", gridTemplateColumns: Array.from({ length: count }, () => "1fr" as const), gap: SPACE.inset, flexShrink: 0 }}
    >
      {apps.map((app) => (
        <AppCard key={app.id} app={app} />
      ))}
    </View>
  );
}
