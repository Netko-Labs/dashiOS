/**
 * The lock's motion, drawn from here (LK-4; decisions.md D988): a lock surface can't animate by itself, so while
 * a motion runs the screen is drawn again every `frameMs` and each part takes its place from the time since the
 * scene changed (motion.ts). Nothing ticks at rest.
 */

import { LOCK_SCREEN } from "@dashios/ui";
import { useEffect, useState } from "react";
import { AT_REST, BACK_MS, backFrame, REACH_MS, type ReachFrame, reachFrame } from "./motion.ts";
import type { SceneState } from "./scene.ts";

/** Drawn again every frame while `running`; the time now (ms). */
export function useFrames(running: boolean): number {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTick((tick) => tick + 1), LOCK_SCREEN.motion.frameMs);
    return () => clearInterval(timer);
  }, [running]);
  return Date.now();
}

/** The frame the scene is at now: reaching, going back, or still. */
export function useReachFrame(scene: SceneState, reduced: boolean): ReachFrame {
  const elapsed = Date.now() - scene.since;
  const running = elapsed < (scene.phase === "reach" ? REACH_MS : BACK_MS);
  const now = useFrames(running);
  const ms = now - scene.since;
  return scene.phase === "reach" ? reachFrame(Math.min(ms, REACH_MS), reduced) : Number.isFinite(scene.since) ? backFrame(ms, reduced) : AT_REST;
}
