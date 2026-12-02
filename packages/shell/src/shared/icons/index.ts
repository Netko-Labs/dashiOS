export { type CheckId, type CheckResult, checkDashicon } from "./checks.ts";
export { dashiconKey, dashiconPath, iconFile, pictureFile } from "./files.ts";
export { parseDashicon } from "./format.ts";
export { DashiIcon, type DashiIconProps } from "./icon.tsx";
export { globMatches, KNOWN_ICONS, type KnownApp, knownApp, knownApps, knownGlow } from "./known.ts";
export { HOTARU_FADE, setIconMotion } from "./lib/fade.ts";
export type { DashiconSource, IconLayer, IconShape } from "./lib/schema.ts";
export type { IconMode } from "./lib/tones.ts";
export { glyphTones, lightTone } from "./lib/tones.ts";
export { type IconShapeMeasure, MEASURE_SIDE, shapeOf } from "./measure.ts";
export { coderOf, measureArgs, measureIcon } from "./measure-run.ts";
export {
  iconChoiceKey,
  type OtherIconsChoice,
  type OtherLook,
  otherGlow,
  otherIconFile,
  otherLook,
  rememberShape,
  setOtherIconsChoice,
  useOtherLook,
} from "./others.ts";
export { canvasRatio, type Drawing, drawingOf, frameOf, iconSvg, SMALL_BELOW } from "./pictures.ts";
export { dashicon, GENERIC, ICONS_DIR, iconKeys, keyOfThemeName, loadDashicon, themeNameOf } from "./set.ts";
export { SQUIRCLE_SVG } from "./squircle.ts";
export { type Symbolic, symbolicOf } from "./symbolic.ts";
export { symbolicPath, THEME_SIZES, type ThemeJob, themeJobs, themeSvg } from "./theme.ts";
export type { Dashicon, IconLook } from "./types.ts";
