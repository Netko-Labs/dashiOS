// One paid request, only when invoked explicitly. No desktop or agent context.
import { int, isRecord, maybe, obj } from "../packages/schema/src/index.ts";
import { FLASH_ULTRAFAST } from "../packages/shell/src/agents/ask/fireworks.ts";

const endpoint = "https://api.fireworks.ai/inference/v1/chat/completions";
const maxTokens = 4096;
const target = 1400;
const usage = obj({ completion_tokens: int({ min: 2, max: maxTokens }) }, { strict: false });

class BenchmarkError extends Error {}

type RequestFlash = (url: string, init: RequestInit) => Promise<Response>;
interface Sample {
  tokens: number;
  firstSeconds: number;
  serverSeconds: number;
  elapsedSeconds: number;
  decodeTPS: number;
  overallTPS: number;
}

function seconds(metrics: unknown, headers: Headers, name: string): number {
  const value = (isRecord(metrics) ? metrics[name] : undefined) ?? headers.get(`fireworks-${name}`);
  const parsed = typeof value === "string" && value.trim() ? Number(value) : value;
  if (typeof parsed !== "number" || !Number.isFinite(parsed) || parsed < 0) throw new BenchmarkError(`Missing or invalid Fireworks timing (${name}).`);
  return parsed;
}

export async function benchmark(key: string, send: RequestFlash = fetch, now = () => performance.now()): Promise<Sample> {
  if (!key.trim()) throw new BenchmarkError("Set FIREWORKS_API_KEY for one paid DeepSeek Flash Ultra-fast request.");
  const started = now();
  const response = await send(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(90_000),
    headers: { Authorization: `Bearer ${key.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: FLASH_ULTRAFAST,
      messages: [{ role: "user", content: "Write a detailed 3000-word tutorial on implementing a text editor in Rust. Include code and tests." }],
      max_tokens: maxTokens,
      perf_metrics_in_response: true,
      stream: false,
    }),
  });
  if (!response.ok) throw new BenchmarkError(`Fireworks returned HTTP ${response.status}. Check the key, route access and available credit.`);
  const body: unknown = await response.json();
  const elapsedSeconds = (now() - started) / 1000;
  const tokens = isRecord(body) && maybe(usage, body.usage)?.completion_tokens;
  if (!tokens) throw new BenchmarkError("Missing or invalid completion token count.");
  const firstSeconds = seconds(body.perf_metrics, response.headers, "server-time-to-first-token");
  const serverSeconds = seconds(body.perf_metrics, response.headers, "server-processing-time");
  if (serverSeconds <= firstSeconds || elapsedSeconds <= 0) throw new BenchmarkError("Invalid timing interval.");
  // The first token has already been generated at TTFT.
  const decodeTPS = (tokens - 1) / (serverSeconds - firstSeconds);
  return { tokens, firstSeconds, serverSeconds, elapsedSeconds, decodeTPS, overallTPS: tokens / elapsedSeconds };
}

if (import.meta.main) {
  try {
    const sample = await benchmark(process.env.FIREWORKS_API_KEY ?? "");
    console.log(FLASH_ULTRAFAST);
    console.log(
      `${sample.tokens} completion tokens · first token on server ${(sample.firstSeconds * 1000).toFixed(0)} ms · total ${sample.elapsedSeconds.toFixed(3)} s`,
    );
    console.log(`Server decode estimate ${sample.decodeTPS.toFixed(1)} tokens/s (${sample.decodeTPS >= target ? "reached" : "below"} ${target})`);
    console.log(`End to end ${sample.overallTPS.toFixed(1)} tokens/s`);
  } catch (error) {
    console.error(error instanceof BenchmarkError ? error.message : "Could not complete the Fireworks request.");
    process.exitCode = 1;
  }
}
