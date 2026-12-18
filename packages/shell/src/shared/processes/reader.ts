/**
 * One lazy /proc reader shared by the shell's battery and graphics monitors.
 * A desktop with neither a battery nor a second GPU starts no worker. The UI
 * never falls back to doing a scan itself, even when the reader fails.
 */

import type { ProcessFds } from "./devices.ts";
import type { AppCatalog } from "./identity.ts";
import type { Reply, Request, Result, Scan } from "./lib/monitor-reader.ts";
import type { CpuLook } from "./read.ts";

/** Give up before even the faster monitor (graphics, every 15 s) asks again. */
const SCAN_MS = 10_000;

/** Only the two kinds of scan can cross this boundary. */
export interface ReaderWorker {
  onmessage: ((event: MessageEvent<Reply>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(request: Request): void;
  unref(): void;
  terminate(): void;
}

export class ProcessReader {
  private worker: ReaderWorker | null = null;
  private readonly pending = new Map<number, (result: Result) => void>();
  private next = 0;
  private catalog: AppCatalog | undefined;
  private closed = false;

  constructor(private readonly create: () => ReaderWorker = () => new Worker(new URL("./lib/monitor-reader.ts", import.meta.url))) {}

  async cpu(apps?: AppCatalog): Promise<CpuLook> {
    const result = await this.read({ kind: "cpu", apps: apps !== this.catalog ? apps : undefined });
    if (result.kind !== "cpu") throw new Error("wrong reply to CPU scan");
    return result.look;
  }

  async devices(nodes: readonly string[]): Promise<ProcessFds[]> {
    const result = await this.read({ kind: "devices", nodes });
    if (result.kind !== "devices") throw new Error("wrong reply to device scan");
    return result.holders;
  }

  close(): void {
    this.closed = true;
    this.stop("process reader closed");
  }

  private start(): ReaderWorker {
    const worker = this.create();
    worker.onmessage = (event: MessageEvent<Reply>) => {
      if (this.worker !== worker) return;
      const { id, result } = event.data;
      this.pending.get(id)?.(result);
    };
    worker.onerror = (event) => {
      if (worker === this.worker) this.stop(event.message);
    };
    worker.unref();
    return worker;
  }

  private read(scan: Scan): Promise<Result> {
    return new Promise((resolve, reject) => {
      if (this.closed) throw new Error("process reader closed");
      const worker = (this.worker ??= this.start());
      const id = ++this.next;
      const timer = setTimeout(() => this.stop("process scan timed out"), SCAN_MS);
      this.pending.set(id, (result) => {
        clearTimeout(timer);
        this.pending.delete(id);
        if (result.kind === "error") reject(new Error(result.message));
        else resolve(result);
      });
      try {
        worker.postMessage({ id, scan });
        if (scan.kind === "cpu" && scan.apps) this.catalog = scan.apps;
      } catch (error) {
        this.stop(String(error));
      }
    });
  }

  private stop(message: string): void {
    const worker = this.worker;
    this.worker = null;
    this.catalog = undefined;
    for (const done of this.pending.values()) done({ kind: "error", message });
    worker?.terminate();
  }
}
