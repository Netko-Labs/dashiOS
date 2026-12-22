/**
 * An app's icon as a picture (design.html IC-1, IC-8). Dashi's own (a `.dashicon`, `iconPath`) is drawn by the
 * icon engine in the mode in use, one still picture whether its app runs or not (IC-5, D1410); another app's is the file its entry names, or the generic
 * icon when the host cannot draw that file (an XPM, a TIFF, a path that is gone). The host says so itself (`Picture`,
 * @dashios/ui), so nothing reads the file first (decisions.md D133). `style.width` is the tile's side.
 */

import { Picture, type PictureProps, useDark } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { DashiIcon, dashiconKey, frameOf, GENERIC, type IconLook, otherIconFile, useOtherLook } from "../icons/index.ts";

export interface AppIconProps extends Pick<PictureProps, "source" | "resizeMode" | "style"> {
  /** The largest side it is drawn at, when it changes size (the Dock's magnification): one picture for every size, scaled (D1414). */
  pictureSize?: number;
  /** The side it rests at, when it changes size: its edge by night is one device pixel there (IC2-8). */
  restSize?: number;
  /** Over its own ground (the default), on the Dock's glass, or the glyph alone (the taskbar). */
  host?: IconLook["host"];
}

/** The side an icon is drawn at when its style doesn't say. */
const DEFAULT_SIDE = 48;

const sideOf = (style: PictureProps["style"]): number => (typeof style?.width === "number" ? style.width : DEFAULT_SIDE);
const opacityOf = (style: PictureProps["style"]): number => (typeof style?.opacity === "number" ? style.opacity : 1);

export function AppIcon({ source, resizeMode, style, pictureSize, restSize, host = "solid" }: AppIconProps): ReactNode {
  const key = dashiconKey(source);
  const size = sideOf(style);
  const drawn = pictureSize ?? size;
  const rest = restSize ?? size;
  if (key !== null) return <DashiIcon name={key} size={size} pictureSize={drawn} restSize={rest} host={host} opacity={opacityOf(style)} />;
  return <OtherIcon source={source} resizeMode={resizeMode} style={style} host={host} pictureSize={drawn} />;
}

/**
 * Another maker's icon (IC-8): on Dashi's milk or as it is, as its look says (others.ts), laid as Dashi's own are; as
 * the file is until its measure is in (a moment, the first time); the generic icon when the host can't draw it.
 */
function OtherIcon({
  source,
  resizeMode,
  style,
  host,
  pictureSize,
}: Pick<AppIconProps, "source" | "resizeMode" | "style"> & { host: IconLook["host"]; pictureSize: number }) {
  const mode = useDark() ? "dark" : "light";
  const other = useOtherLook(source);
  const size = sideOf(style);
  const generic = <DashiIcon name={GENERIC} size={size} pictureSize={pictureSize} host={host} opacity={opacityOf(style)} />;
  if (!other) {
    const look = { ...(resizeMode ? { resizeMode } : {}), ...(style ? { style } : {}) };
    return <Picture source={source} {...look} fallback={generic} />;
  }
  const { side, offset } = frameOf(host === "bare" ? "bare" : "tile", size);
  return (
    <View style={{ width: size, height: size, opacity: opacityOf(style) }}>
      <View style={{ position: "absolute", left: offset, top: offset, width: side, height: side }}>
        <Picture source={otherIconFile(source, other, { mode, host, size: pictureSize })} style={{ width: side, height: side }} fallback={generic} />
      </View>
    </View>
  );
}
