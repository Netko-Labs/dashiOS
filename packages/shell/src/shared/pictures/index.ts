// Pictures for Preview and Photos: a file's size and turn from its header, ImageMagick for what Metal cannot draw as
// it is, the helper programs run under limits, and the cache the copies are kept in.
export type { CacheEntry, Stamp } from "./cache.ts";
export { cacheFile, cacheKey, cacheRoot, ensureCache, MAX_CACHE_AGE_MS, MAX_CACHE_BYTES, partialName, pruneCache, pruneList, publish } from "./cache.ts";
export type { ConvertRequest, ExportFormat } from "./convert.ts";
export {
  CONVERT_MEMORY_MIB,
  CONVERT_TIMEOUT_MS,
  convertible,
  convertPngArgs,
  EXPORT_FORMATS,
  exportImageArgs,
  fittedJpegArgs,
  MAX_NATIVE_PIXELS,
  magickArgs,
  parseReadable,
  REDUCED_PIXELS,
  THUMB_SIDE,
  thumbnailArgs,
  tileJpegArgs,
  turnPngArgs,
} from "./convert.ts";
export type { Size } from "./dimensions.ts";
export { exifOrientation, HEADER_BYTES, jpegOrientation, readSize, svgSize, swapsSides } from "./dimensions.ts";
export type { RunOptions, RunResult } from "./tools.ts";
export { haveTool, limited, runTool, toolEnv } from "./tools.ts";
