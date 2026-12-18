/**
 * A picture of the file itself, where one can be shown in place of its icon: a cached thumbnail, or a small original;
 * null for anything else. One a thumbnailer makes later repaints whoever asked.
 */

import { useMemo, useSyncExternalStore } from "react";
import type { FileItem } from "../files/index.ts";
import { previewFor, thumbnails } from "./lib/icons.ts";

export function useFilePicture(item: FileItem, pixels: number, cacheDir: string): string | null {
  // A thumbnail made since (thumbnailer.ts) is found on the next look.
  const made = useSyncExternalStore(thumbnails(cacheDir).subscribe, thumbnails(cacheDir).getVersion);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `made` says when to look in the cache again
  return useMemo(() => previewFor(item, pixels, cacheDir), [item, pixels, cacheDir, made]);
}
