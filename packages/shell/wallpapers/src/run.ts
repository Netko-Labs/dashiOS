/**
 * The renderer's pool: a scene's per-pixel function run over a whole picture in parallel workers (worker.ts), each
 * taking every n-th row, `spp` stratified samples a pixel, into one shared Float32 picture. Files only: no display,
 * no socket. Ported from the Mochi set's `walls/src/r/run.js`.
 */

import { availableParallelism } from "node:os";
import { alloc } from "./image.ts";

/** What a worker is asked to do: one pass of a scene over its share of the rows. */
export interface PassJob {
  scene: string;
  sab: SharedArrayBuffer;
  width: number;
  height: number;
  channels: number;
  state: Record<string, unknown>;
  id: number;
  count: number;
  spp: number;
}

/** The workers a render may use: a few, so a render beside a build leaves the machine usable. */
export const defaultWorkers = (): number => Math.max(1, Math.min(8, availableParallelism() - 4));

export class Pool {
  private readonly workers: Worker[];

  constructor(count: number = defaultWorkers()) {
    this.workers = Array.from({ length: count }, () => new Worker(new URL("./worker.ts", import.meta.url).href));
  }

  /** Runs the scene at `scene` (a path) over a `width` × `height` picture and returns it, linear light. */
  async pass(scene: string, width: number, height: number, state: Record<string, unknown>, spp = 4): Promise<Float32Array> {
    const picture = alloc(width, height, 3);
    const count = this.workers.length;
    await Promise.all(
      this.workers.map(
        (worker, id) =>
          new Promise<void>((resolve, reject) => {
            worker.onmessage = () => resolve();
            worker.onerror = (event) => reject(new Error(event.message));
            const job: PassJob = { scene, sab: picture.buffer as SharedArrayBuffer, width, height, channels: 3, state, id, count, spp };
            worker.postMessage(job);
          }),
      ),
    );
    return picture;
  }

  stop(): void {
    for (const worker of this.workers) worker.terminate();
  }
}
