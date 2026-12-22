/** One placed widget: its card (glows when it holds the tally, ringed pink when its agent asks), and its kind's view inside. */

import { SPACE } from "@dashios/ui";
import { Card } from "../../card.tsx";
import { widgetInfo } from "../../catalog.ts";
import { useWidgetEnv } from "../../env.tsx";
import type { HubRun, WidgetInfo, WidgetKind, WidgetSize } from "../../types.ts";
import { useSource } from "../data.ts";
import { AgentsWidget } from "./agents.tsx";
import { CalendarWidget } from "./calendar.tsx";
import { ExtensionView } from "./extension.tsx";
import { MediaWidget } from "./media.tsx";
import { NotesWidget } from "./notes.tsx";
import { RundownWidget } from "./rundown.tsx";
import { BatteryWidget, ClockWidget, SystemWidget, WorldWidget } from "./simple.tsx";
import { TimerWidget } from "./timer.tsx";
import { WeatherWidget } from "./weather.tsx";

const NO_RUNS: readonly HubRun[] = [];

/** Whether an agent the Agents widget shows asks the person (CO-11: its card is ringed pink). */
export const agentAsks = (runs: readonly HubRun[]): boolean => runs.some((run) => run.ended === null && run.question !== null);

/** A one-row card (Mini, Compact, a strip): tighter, its corner 14 (CO-11). */
export const oneRow = (size: WidgetSize): boolean => size === "mini" || size === "compact" || size === "strip";

/** The widget kind a tally key belongs to: "timer:t1" → timer. */
export function kindOfKey(key: string): WidgetKind | null {
  const prefix = key.slice(0, key.indexOf(":"));
  return ({ timer: "timer", media: "media", event: "calendar", run: "agents", ask: "agents", weather: "weather" } as const)[prefix as "timer"] ?? null;
}

function Body({ kind, size, air, preview }: { kind: WidgetKind; size: WidgetSize; air: boolean; preview: boolean }) {
  const { hub } = useWidgetEnv();
  const extensions = useSource(hub?.extensions, []);
  switch (kind) {
    case "rundown":
      return <RundownWidget size={size} />;
    case "clock":
      return <ClockWidget size={size} />;
    case "world":
      return <WorldWidget size={size} />;
    case "calendar":
      return <CalendarWidget size={size} />;
    case "weather":
      return <WeatherWidget size={size} />;
    case "battery":
      return <BatteryWidget size={size} />;
    case "system":
      return <SystemWidget size={size} />;
    case "media":
      return <MediaWidget size={size} air={air} />;
    case "timer":
      return <TimerWidget size={size} />;
    case "notes":
      return <NotesWidget size={size} preview={preview} />;
    case "agents":
      return <AgentsWidget size={size} />;
    default:
      return <ExtensionView widget={extensions.find((each) => each.info.kind === kind)} />;
  }
}

export interface WidgetTileProps {
  kind: WidgetKind;
  size: WidgetSize;
  width: number;
  height: number;
  /** Whether the person allowed this one's private details on the lock screen. */
  showPrivate?: boolean;
  /** The tally's holder is drawn here (and not as a live card above). */
  air: boolean;
  /** Paper's solid twin, not glass: a preview inside the gallery's glass (GL-2). */
  solid?: boolean;
  testID?: string;
  onPress?: () => void;
  onContext?: () => void;
  onHoverChange?: (hovered: boolean) => void;
}

export function WidgetTile({ kind, size, width, height, showPrivate, air, solid, testID, onPress, onContext, onHoverChange }: WidgetTileProps) {
  const env = useWidgetEnv();
  const extensions = useSource(env.hub?.extensions, []);
  const runs = useSource(env.hub?.runs, NO_RUNS);
  const info: WidgetInfo | null = widgetInfo(
    kind,
    extensions.map((each) => each.info),
  );
  const compact = oneRow(size);
  return (
    <Card
      look={{
        colours: env.colours,
        colour: info?.colour ?? null,
        air,
        houseDown: env.tally.houseDown && !air,
        redact: env.locked && !showPrivate && info?.holdsPrivate === true,
        asks: kind === "agents" && agentAsks(runs),
      }}
      width={width}
      height={height}
      compact={compact}
      {...(solid ? { solid } : {})}
      {...(compact && size === "mini" ? { padding: SPACE.gap } : {})}
      {...(testID ? { testID } : {})}
      {...(onPress ? { onPress } : {})}
      {...(onContext ? { onContext } : {})}
      {...(onHoverChange ? { onHoverChange } : {})}
    >
      <Body kind={kind} size={size} air={air} preview={!!solid} />
    </Card>
  );
}
