/** Read an awake NVIDIA GPU only on request. The trial stays in a separate
 * process. Closing its answer pipe tells it to restore the previous value. */

import { existsSync } from "node:fs";
import { type Infer, int, maybe, nullable, obj, str } from "@dashi/shape";

const TOOL = "/usr/libexec/dashi/dashi-gpu-clocks";
const PKEXEC = "/usr/bin/pkexec";
const CARD = /^card[0-9]{1,3}$/;
const GPU = /^GPU-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const Offset = obj({ min: int(), max: int(), current: int() });
const Report = obj({ id: str(), graphics: nullable(Offset), memory: nullable(Offset) });
export type Clocks = Infer<typeof Report>;
export type ClockDomain = "graphics" | "memory";
export interface ClockTest {
  answer: (keep: boolean) => void;
  result: Promise<"kept" | "restored">;
}

export function clockToolInstalled(): boolean {
  return existsSync(TOOL) && existsSync(PKEXEC);
}

export function parseClocks(text: string): Clocks | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const data = maybe(Report, raw);
  if (!data || !GPU.test(data.id) || !(data.graphics || data.memory)) return null;
  for (const offset of [data.graphics, data.memory]) {
    if (!offset) continue;
    const { min, max, current } = offset;
    if (min < -10000 || max > 10000 || min >= max || min > 0 || max < 0 || current < min || current > max) return null;
  }
  return data;
}

function failure(code: number, error: string): Error {
  if (code === 126 || code === 127) return new Error("Clock change was not authorized.");
  const message = error.trim();
  if (/^[A-Za-z0-9 .',-]{1,170}$/.test(message)) return new Error(message);
  return new Error("Could not confirm the graphics clock. Check the driver before trying again.");
}

async function inspect(card: string): Promise<Clocks> {
  if (!CARD.test(card)) throw new Error("Invalid graphics card.");
  const child = Bun.spawn([TOOL, "inspect", card], { stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: 8000 });
  const [output, error, code] = await Promise.all([child.stdout.text(), child.stderr.text(), child.exited]);
  if (code !== 0) throw failure(code, error);
  const clocks = parseClocks(output);
  if (!clocks) throw new Error("The driver did not return usable clock limits.");
  return clocks;
}

/** No paths, programs or requests for clock changes come from profiles. */
export function clockArguments(card: string, data: Clocks, domain: ClockDomain, target: number): string[] {
  const offset = data[domain];
  if (
    !CARD.test(card) ||
    !GPU.test(data.id) ||
    !offset ||
    !Number.isInteger(target) ||
    target < offset.min ||
    target > offset.max ||
    target === offset.current
  ) {
    throw new Error("Check the card and choose a different offset within the driver limits.");
  }
  return [PKEXEC, "--disable-internal-agent", TOOL, "try", card, data.id, domain, String(offset.current), String(target)];
}

export async function clockReply(output: ReadableStream<Uint8Array>, ready: () => void): Promise<"kept" | "restored" | null> {
  const reader = output.getReader();
  const decoder = new TextDecoder();
  let reply = "";
  let announced = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      reply += decoder.decode(value, { stream: true });
      if (reply.length > 32) return null;
      if (!announced && reply.startsWith("trial\n")) {
        announced = true;
        ready();
      }
    }
  } finally {
    reader.releaseLock();
  }
  if (reply === "trial\nkept\n") return "kept";
  return reply === "trial\nrestored\n" ? "restored" : null;
}

function start(card: string, data: Clocks, domain: ClockDomain, target: number, ready: () => void): ClockTest {
  const child = Bun.spawn(clockArguments(card, data, domain, target), { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  let sent = false;
  let active = false;
  const answer = (keep: boolean) => {
    if (sent || (keep && !active)) return;
    sent = true;
    try {
      child.stdin.write(keep ? "k" : "r");
      void Promise.resolve(child.stdin.end()).catch(() => {});
    } catch {
      // A closed pipe means the helper already decided.
    }
  };
  const output = clockReply(child.stdout, () => {
    active = true;
    if (!sent) ready();
  });
  const result = Promise.all([output, child.stderr.text(), child.exited])
    .then(([reply, error, code]) => {
      if (code !== 0 || reply === null) throw failure(code, error);
      return reply;
    })
    .finally(() => answer(false));
  return { answer, result };
}

export const clockTool = { inspect, start };
