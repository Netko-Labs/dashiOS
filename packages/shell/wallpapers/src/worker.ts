/**
 * A render worker (run.ts): imports the scene, prepares its per-pixel function, runs it over its share of the rows
 * (every n-th row from its id), `spp` samples a pixel on a stratified grid, and writes into the shared picture.
 */

import { isRecord } from "@dashios/schema";
import type { PassJob } from "./run.ts";
import type { Pixel, Scene } from "./scene.ts";

declare const self: Worker;

const isScene = (value: unknown): value is Scene => isRecord(value) && typeof value.prepare === "function";

const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

function parseJob(value: unknown): PassJob | null {
  if (!isRecord(value)) return null;
  const { scene, sab, width, height, channels, state, id, count, spp } = value;
  if (typeof scene !== "string" || !(sab instanceof SharedArrayBuffer) || !isRecord(state)) return null;
  if (!isCount(width) || !isCount(height) || !isCount(channels) || !isCount(id) || !isCount(count) || !isCount(spp)) return null;
  return { scene, sab, width, height, channels, state, id, count, spp };
}

let loaded: { path: string; scene: Scene } | null = null;

async function sceneAt(path: string): Promise<Scene> {
  if (loaded?.path === path) return loaded.scene;
  const module: unknown = await import(path);
  if (!isScene(module)) throw new Error(`${path} is not a scene (it exports no prepare)`);
  loaded = { path, scene: module };
  return module;
}

/** Every pixel of the job's rows, each the mean of its samples. */
function render(job: PassJob, px: Pixel): void {
  const out = new Float32Array(job.sab);
  const { width, height, channels } = job;
  const tmp = new Float64Array(channels);
  const acc = new Float64Array(channels);
  const grid = Math.max(1, Math.round(Math.sqrt(job.spp)));
  const samples = grid * grid;
  for (let y = job.id; y < height; y += job.count) {
    for (let x = 0; x < width; x++) {
      acc.fill(0);
      for (let sy = 0; sy < grid; sy++) {
        for (let sx = 0; sx < grid; sx++) {
          tmp.fill(0);
          px(x + (sx + 0.5) / grid, y + (sy + 0.5) / grid, tmp);
          for (let c = 0; c < channels; c++) acc[c] = (acc[c] as number) + (tmp[c] as number);
        }
      }
      const at = (y * width + x) * channels;
      for (let c = 0; c < channels; c++) out[at + c] = (acc[c] as number) / samples;
    }
  }
}

self.onmessage = async (event: MessageEvent) => {
  const job = parseJob(event.data);
  if (job === null) throw new Error("a render worker was sent something that is not a job");
  const scene = await sceneAt(job.scene);
  render(job, scene.prepare({ ...job.state, width: job.width, height: job.height }));
  self.postMessage("done");
};
