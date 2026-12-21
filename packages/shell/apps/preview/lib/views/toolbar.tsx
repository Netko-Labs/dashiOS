/**
 * Preview's chrome row: the window's title and its size words (the kit's
 * WindowTitle), the busy spinner and the toolbar buttons (moving, zooming, rotating, and the rest; what doesn't fit
 * is in "…", fold.ts). Every glyph names itself in a tooltip and to a screen
 * reader (UI-3), with the menu bar's words. The row is measured, so what it
 * holds is planned to fit (fold.ts), never cut at the edge.
 */

import { INFO, type MenuItem, MORE, Spinner, ToolbarButton, TYPE, useColors, WindowTitle } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { Fragment } from "react";
import { DIVIDER, dividerBefore, MEASURES, SPINNER_SIZE, TOOLS, type ToolbarPlan, type ToolId } from "../fold.ts";
import * as glyphs from "../glyphs.ts";
import { KEYS } from "../menus.ts";

export interface ToolbarProps {
  /** Previous and next: the folder's images, or a PDF's pages. */
  canPrevious: boolean;
  canNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  /** "3 of 12" beside the arrows, for a PDF (VS-8: a place is written one way). */
  position: string | null;
  zoomLabel: string;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFit: () => void;
  onActual: () => void;
  canTurn: boolean;
  onTurnLeft: () => void;
  onTurnRight: () => void;
  onInfo: () => void;
  onMore: (bounds: { x: number; y: number; width: number; height: number } | undefined) => void;
  /** "…"'s menu is open: the button stays lit. */
  moreOpen?: boolean;
  /** A file is open (it may still be loading, or not showable). Without one the toolbar holds nothing: there is nothing to act on. */
  hasFile: boolean;
  hasPicture: boolean;
  /** "Page" or "Image", for the names of Previous and Next. */
  unit: "Page" | "Image";
  /** The tools that fit, in drawing order (fold.ts); the others are rows of "…". All of them when left out. */
  shown?: readonly ToolId[];
}

function Divider() {
  const colors = useColors();
  return (
    <View
      style={{ width: DIVIDER.width, height: DIVIDER.height, marginLeft: DIVIDER.margin, marginRight: DIVIDER.margin, backgroundColor: colors.separator }}
    />
  );
}

function Tool({ tool, props }: { tool: ToolId; props: ToolbarProps }) {
  const colors = useColors();
  const { hasPicture } = props;
  const unit = props.unit.toLowerCase();
  switch (tool) {
    case "move":
      return (
        <>
          <ToolbarButton glyph={glyphs.CHEVRON_LEFT} testID="previous" tooltip={`Previous ${unit}`} disabled={!props.canPrevious} onPress={props.onPrevious} />
          {props.position !== null && (
            <View testID="position" style={{ minWidth: MEASURES.position, alignItems: "center" }}>
              <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.textMuted, textAlign: "center" }}>
                {props.position}
              </Text>
            </View>
          )}
          <ToolbarButton glyph={glyphs.CHEVRON_RIGHT} testID="next" tooltip={`Next ${unit}`} disabled={!props.canNext} onPress={props.onNext} />
        </>
      );
    case "zoom":
      return (
        <>
          <ToolbarButton glyph={glyphs.ZOOM_OUT} testID="zoom-out" tooltip="Zoom out" disabled={!hasPicture} onPress={props.onZoomOut} />
          {props.zoomLabel !== "" && (
            // Centred between − and +, as the PDF's "3 / 12" is between the arrows.
            <View testID="zoom-level" style={{ minWidth: MEASURES.zoomLevel, alignItems: "center" }}>
              <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.text, textAlign: "center" }}>
                {props.zoomLabel}
              </Text>
            </View>
          )}
          <ToolbarButton glyph={glyphs.ZOOM_IN} testID="zoom-in" tooltip="Zoom in" disabled={!hasPicture} onPress={props.onZoomIn} />
        </>
      );
    case "fit":
      return <ToolbarButton glyph={glyphs.FIT} testID="fit" tooltip="Zoom to fit" disabled={!hasPicture} onPress={props.onFit} />;
    case "actual":
      return <ToolbarButton glyph={glyphs.ACTUAL} testID="actual" tooltip="Actual size" disabled={!hasPicture} onPress={props.onActual} />;
    case "turn":
      return (
        <>
          <ToolbarButton glyph={glyphs.ROTATE_LEFT} testID="rotate-left" tooltip="Rotate left" disabled={!props.canTurn} onPress={props.onTurnLeft} />
          <ToolbarButton glyph={glyphs.ROTATE_RIGHT} testID="rotate-right" tooltip="Rotate right" disabled={!props.canTurn} onPress={props.onTurnRight} />
        </>
      );
    case "info":
      return <ToolbarButton glyph={INFO} testID="info" tooltip="Get info" disabled={!hasPicture} onPress={props.onInfo} />;
  }
}

/**
 * The tools worth showing: all of them for a file that is shown; for one
 * that can't be (PA-6), only the arrows to the folder's other pictures, when
 * it has some. Zooming, turning and Info would have nothing to act on.
 */
export function toolsFor(tools: readonly ToolId[], { failed, canMove }: { failed: boolean; canMove: boolean }): ToolId[] {
  return failed ? tools.filter((tool) => tool === "move" && canMove) : [...tools];
}

/** The tools that didn't fit, as the first rows of "…", in drawing order, with their keys from the menu bar's table (menus.ts KEYS, UI-17). */
export function foldedItems(folded: readonly ToolId[], props: ToolbarProps): MenuItem[] {
  const noPicture = !props.hasPicture;
  const rows: Readonly<Record<ToolId, MenuItem[]>> = {
    move: [
      { label: `Previous ${props.unit}`, keys: KEYS.previous, onPress: props.onPrevious, disabled: !props.canPrevious },
      { label: `Next ${props.unit}`, keys: KEYS.next, onPress: props.onNext, disabled: !props.canNext },
    ],
    zoom: [
      { label: "Zoom Out", keys: KEYS["zoom-out"], onPress: props.onZoomOut, disabled: noPicture },
      { label: "Zoom In", keys: KEYS["zoom-in"], onPress: props.onZoomIn, disabled: noPicture },
    ],
    fit: [{ label: "Zoom to Fit", keys: KEYS.fit, onPress: props.onFit, disabled: noPicture }],
    actual: [{ label: "Actual Size", keys: KEYS.actual, onPress: props.onActual, disabled: noPicture }],
    turn: [
      { label: "Rotate Left", keys: KEYS["rotate-left"], onPress: props.onTurnLeft, disabled: !props.canTurn },
      { label: "Rotate Right", keys: KEYS["rotate-right"], onPress: props.onTurnRight, disabled: !props.canTurn },
    ],
    info: [{ label: "Details", keys: KEYS.info, onPress: props.onInfo, disabled: noPicture }],
  };
  return folded.flatMap((tool) => rows[tool]);
}

export function PreviewToolbar(props: ToolbarProps) {
  // The empty window's way in is its Open… button and drops; a row of disabled glyphs would only say "not yet".
  if (!props.hasFile) return null;
  const shown = props.shown ?? TOOLS;
  return (
    <>
      {shown.map((tool) => (
        <Fragment key={tool}>
          {dividerBefore(shown, tool) && <Divider />}
          <Tool tool={tool} props={props} />
        </Fragment>
      ))}
      {/* "…": the rest of the commands, in a menu that hangs from it, lit while it is open. */}
      <ToolbarButton glyph={MORE} testID="more" tooltip="More" active={props.moreOpen === true} onPress={(event) => props.onMore(event.bounds)} />
    </>
  );
}

/**
 * The chrome row, as planned (fold.ts): the window's title through the kit's
 * `WindowTitle` (the name 13 Bold, the size words 13 muted after " — ", VS-2,
 * VS-8), then the spinner while `busy` and the tools that fit, as the
 * title's `after`, which keep their width while the words give way.
 * `onRoom` reports the row's measured width, the plan's input. With the
 * compositor's own title bar (`titled` false) the row holds the tools alone.
 */
export function ToolbarRow({
  title,
  titled,
  plan,
  busy,
  props,
  shown,
  onRoom,
}: {
  title: string;
  /** The row draws the name (the unified title bar). */
  titled: boolean;
  plan: ToolbarPlan;
  busy: boolean;
  props: ToolbarProps;
  /** The tools that fit, after the ones a file that can't be shown loses (toolsFor). */
  shown: readonly ToolId[];
  onRoom: (width: number) => void;
}) {
  const tools = (
    <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", gap: MEASURES.gap }}>
      {busy && <Spinner testID="busy" size={SPINNER_SIZE} />}
      <PreviewToolbar {...props} shown={shown} />
    </View>
  );
  return (
    // The whole row after the window controls, measured (from a zero basis, so what it holds never moves it):
    // the name, then the words and the tools that fit what it leaves, whole: never a button cut at the edge.
    <View
      testID="toolbar-room"
      onLayout={(bounds) => onRoom(bounds.width)}
      style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-end" }}
    >
      {titled ? <WindowTitle title={title} {...(plan.detail !== null ? { detail: plan.detail } : {})} after={tools} /> : tools}
    </View>
  );
}
