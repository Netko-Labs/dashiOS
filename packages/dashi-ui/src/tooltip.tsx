/**
 * Tooltips: a control's name, shown in a small label under it after the
 * pointer rests on it. When it shows is metal-ui's tooltip (its trigger: shown
 * after the pointer rests, hidden as it leaves or presses). Where it shows is
 * Dashi's: Metal reports hover with the view's painted bounds, and it can
 * render into another view through a portal: `AppWindow` mounts a layer over
 * everything (`TooltipLayer`), and a control draws its tip there, under it, so
 * the tip is never clipped or painted over by the content under the toolbar.
 */

import { type Bounds, createPortal, Text, View } from "@mirinjs/metal";
import { tooltipPrimitive } from "@mirinjs/metal-ui";
import { createHook } from "@mirinjs/metal-ui/kernel";
import { createContext, type ReactNode, useContext, useState } from "react";
import { OffGlass, useSolidTwin } from "./frosted.tsx";
import { RADIUS, SHADOW, SPACE, TYPE, useColors } from "./theme/index.ts";

/** How long the pointer rests before the tip shows. */
export const TOOLTIP_DELAY_MS = 600;
const GAP = 6;
const MARGIN = 6;

interface Layer {
  host: unknown;
  /** The window's width, 0 until the layer is laid out. */
  width: number;
}

const LayerContext = createContext<Layer | null>(null);

/** Where a tip of `size` goes: centered under `anchor`, kept `MARGIN` inside a window `windowWidth` wide. */
export function tooltipOrigin(anchor: Bounds, size: { width: number; height: number }, windowWidth: number): { x: number; y: number } {
  const centered = anchor.x + (anchor.width - size.width) / 2;
  const right = windowWidth > 0 ? windowWidth - size.width - MARGIN : Number.POSITIVE_INFINITY;
  return { x: Math.round(Math.max(MARGIN, Math.min(centered, right))), y: Math.round(anchor.y + anchor.height + GAP) };
}

/** The layer tips are drawn in: one per window, after everything else (AppWindow mounts it). */
export function TooltipLayer({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<unknown>(null);
  const [width, setWidth] = useState(0);
  return (
    <LayerContext.Provider value={host === null ? null : { host, width }}>
      {children}
      <View ref={setHost as never} onLayout={(bounds) => setWidth(bounds.width)} style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }} />
    </LayerContext.Provider>
  );
}

/** A tip is never glass (GL-6, T-1): regular's solid twin, in a window's inks, whatever it hangs over. */
function Tip(props: { text: string; anchor: Bounds; layer: Layer }) {
  return (
    <OffGlass>
      <TipView {...props} />
    </OffGlass>
  );
}

function TipView({ text, anchor, layer }: { text: string; anchor: Bounds; layer: Layer }) {
  const colors = useColors();
  const ground = useSolidTwin("regular");
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const at = tooltipOrigin(anchor, size ?? { width: 0, height: 0 }, layer.width);
  return createPortal(
    <View
      testID="tooltip"
      onLayout={(bounds) =>
        setSize((now) => (now?.width === bounds.width && now.height === bounds.height ? now : { width: bounds.width, height: bounds.height }))
      }
      style={{
        position: "absolute",
        left: at.x,
        top: at.y,
        // Laid out once unseen, to learn its width, then centered.
        opacity: size === null ? 0 : 1,
        height: 22,
        paddingHorizontal: SPACE.m,
        borderRadius: RADIUS.row,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: ground,
        borderWidth: 1,
        borderColor: colors.separator,
        shadow: SHADOW.sm,
      }}
    >
      <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.text }}>
        {text}
      </Text>
    </View>,
    layer.host,
  );
}

export interface Tooltip {
  /** Pass to the control's `onHoverChange`. */
  onHoverChange: (hovered: boolean, bounds?: Bounds) => void;
  /** Hide it now (the control was pressed). */
  hide: () => void;
  /** Render it anywhere in the control: it draws in the window's layer. */
  node: ReactNode;
}

/** The window's top layer (`AppWindow` mounts it), for a portal: a pop-up button draws its menu there, over everything. Null outside one. */
export function useWindowLayer(): unknown {
  return useContext(LayerContext)?.host ?? null;
}

/** metal-ui's tooltip as a hook: its trigger's rest and its open state, for a tip Dashi draws. */
const useTip = createHook(tooltipPrimitive);

/** A tip for a control; `text` undefined, or no `TooltipLayer` above, shows nothing. */
export function useTooltip(text: string | undefined): Tooltip {
  const layer = useContext(LayerContext);
  const tip = useTip({ delay: TOOLTIP_DELAY_MS });
  // The trigger's own handlers: the rest's timer (cleared when the control goes), the leave, the press.
  const trigger = tip.part("trigger").props;
  const call = (name: "onHoverChange" | "onPress", ...args: unknown[]): void => {
    const handler = trigger[name];
    if (typeof handler === "function") handler(...args);
  };
  const hide = (): void => call("onPress");
  const shown = tip.state.open && tip.state.anchor !== null && layer !== null && text !== undefined;
  return {
    onHoverChange: (hovered, bounds) => {
      if (hovered && (bounds === undefined || text === undefined)) return hide();
      if (bounds) tip.api.setAnchor(bounds);
      call("onHoverChange", hovered);
    },
    hide,
    node: shown && tip.state.anchor ? <Tip text={text} anchor={tip.state.anchor} layer={layer} /> : null,
  };
}
