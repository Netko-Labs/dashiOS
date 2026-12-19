import { expect, test } from "bun:test";
import { benchmark } from "../bench-flash.ts";

const usage = { completion_tokens: 2801, prompt_tokens: 25 };
const perfMetrics = { "server-time-to-first-token": 0.25, "server-processing-time": 2.25 };

test("one pinned request measures generation separately from first-token and round-trip time", async () => {
  const clock = [0, 4000];
  const sample = await benchmark(
    "dummy",
    async (url, init) => {
      expect(url).toBe("https://api.fireworks.ai/inference/v1/chat/completions");
      expect(init.redirect).toBe("error");
      expect(new Headers(init.headers).get("Authorization")).toBe("Bearer dummy");
      expect(JSON.parse(String(init.body))).toMatchObject({
        model: "accounts/fireworks/routers/deepseek-v4p1-flash-1017-ultrafast",
        max_tokens: 4096,
        perf_metrics_in_response: true,
        stream: false,
      });
      return Response.json({ usage, perf_metrics: perfMetrics });
    },
    () => clock.shift() ?? 0,
  );
  expect(sample.decodeTPS).toBe(1400);
  expect(sample.overallTPS).toBe(700.25);
  expect(sample.firstSeconds).toBe(0.25);
});

test("a response with timings only in the headers also works", async () => {
  const headers = { "fireworks-server-time-to-first-token": "0.25", "fireworks-server-processing-time": "2.25" };
  const clock = [0, 3000];
  expect(
    (
      await benchmark(
        "dummy",
        async () => Response.json({ usage }, { headers }),
        () => clock.shift() ?? 0,
      )
    ).decodeTPS,
  ).toBe(1400);
});

test("no key makes no request, errors omit response text and bad measurements fail", async () => {
  let calls = 0;
  const denied = async () => {
    calls++;
    return new Response("private response", { status: 403 });
  };
  await expect(benchmark(" ", denied)).rejects.toThrow("FIREWORKS_API_KEY");
  expect(calls).toBe(0);
  await expect(benchmark("dummy", denied)).rejects.toThrow("Fireworks returned HTTP 403. Check the key, route access and available credit.");
  expect(calls).toBe(1);
  await expect(benchmark("dummy", async () => Response.json({ usage }))).rejects.toThrow("timing");
  await expect(benchmark("dummy", async () => Response.json({ perf_metrics: perfMetrics }))).rejects.toThrow("token count");
  await expect(benchmark("dummy", async () => Response.json({ usage, perf_metrics: { ...perfMetrics, "server-processing-time": 0.2 } }))).rejects.toThrow(
    "interval",
  );
});
