/**
 * Helium's downloads in progress, for "Until the download finishes": asked of
 * Dashi's extension (the agents' browser bridge, `downloads`) when Keep
 * Awake's menu or page opens, and every ten seconds while it waits for one.
 * Without the extension there are none. Each record is parsed; one that isn't
 * a download is left out.
 */

import { int, lenientList, num, obj, optional, str } from "@dashios/schema";
import type { DownloadRef } from "../types.ts";

/** While waiting for a download, look this often. */
export const DOWNLOAD_LOOK_MS = 10_000;

const DownloadShape = obj({ id: int(), state: str(), bytes: optional(num()), total: optional(num()) }, { strict: false });
const DownloadsShape = lenientList(DownloadShape);

/** The downloads still coming, from the extension's records. */
export function downloadsGoing(records: unknown): DownloadRef[] {
  const parsed = DownloadsShape.parse(records);
  if (!parsed.ok) return [];
  return parsed.value
    .filter((download) => download.state === "in_progress")
    .map((download) => {
      const total = download.total ?? 0;
      return { id: String(download.id), left: total > 0 ? Math.max(0, total - (download.bytes ?? 0)) : null };
    });
}

export class DownloadWatch {
  private list: readonly DownloadRef[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    /** The extension's download records, newest first; null without the extension. */
    private readonly ask: () => Promise<unknown>,
    /** The list changed. */
    private readonly changed: () => void,
  ) {}

  get now(): readonly DownloadRef[] {
    return this.list;
  }

  /** Ask again now. */
  async refresh(): Promise<void> {
    let records: unknown = null;
    try {
      records = await this.ask();
    } catch {
      records = null;
    }
    const next = downloadsGoing(records);
    if (JSON.stringify(next) === JSON.stringify(this.list)) return;
    this.list = next;
    this.changed();
  }

  /** Look every ten seconds while something waits for a download. */
  follow(waiting: boolean): void {
    if (waiting && !this.timer) this.timer = setInterval(() => void this.refresh(), DOWNLOAD_LOOK_MS);
    if (!waiting && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  close(): void {
    this.follow(false);
  }
}
