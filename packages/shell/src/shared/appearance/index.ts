export type { CornerName } from "./corners.ts";
export { CORNER_NAMES, CORNER_RADIUS, DEFAULT_CORNERS, isCornerName } from "./corners.ts";
export type { GtkStyle } from "./gtk-colors.ts";
export { accentFill, DEFAULT_STYLE, gnomeAccent, gtk3Colors, gtk4Colors } from "./gtk-colors.ts";
export type { AppLook } from "./look.ts";
export { detectLook, gtkThemeName, INTERFACE_FONT, realProbes, WINDOW_BUTTONS } from "./look.ts";
export {
  CARET_BLINK_TIME_MS,
  CARET_BLINK_TIMEOUT_S,
  DEFAULT_POINTER_SIZE,
  isPointerSize,
  type MotionSettings,
  POINTER_SIZE,
  POINTER_SIZES,
  REDUCE_MOTION,
  readMotionSettings,
} from "./motion.ts";
