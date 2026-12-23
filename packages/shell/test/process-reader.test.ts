import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deviceUsers, stillHolding } from "../src/shared/processes/devices.ts";
import { type CpuLook, catalogFrom, ProcessReader } from "../src/shared/processes/index.ts";
import type { Reply, Request, Result } from "../src/shared/processes/lib/monitor-reader.ts";
import type { ReaderWorker } from "../src/shared/processes/reader.ts";
import { fakeClockEachTest } from "./support/time.ts";

const clock = fakeClockEachTest();
const temporary: string[] = [];
afterEach(() => {
  for (const path of temporary.splice(0)) rmSync(path, { recursive: true, force: true });
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "dashi-fds-"));
  temporary.push(root);
  const node = "/dev/dri/renderD129";
  function holder(pid: number, start = 100, parent = 1) {
    const dir = join(root, String(pid));
    mkdirSync(join(dir, "fd"), { recursive: true });
    const fields = Array(22).fill("0");
    fields[0] = "S";
    fields[1] = String(parent);
    fields[19] = String(start);
    writeFileSync(join(dir, "stat"), `${pid} (app ) name) ${fields.join(" ")}`);
    return join(dir, "fd");
  }
  return { root, node, holder };
}

test("the device scan skips the shell, stops at one match per process and keeps no unrelated paths", () => {
  const { root, node, holder } = fixture();
  symlinkSync(node, join(holder(60), "1"));
  symlinkSync("/dev/null", join(holder(61), "1"));
  holder(79, 95, 77);
  const dir = holder(80, 100, 79);
  symlinkSync("/home/person/private", join(dir, "1"));
  symlinkSync(node, join(dir, "2"));
  symlinkSync(node, join(dir, "3"));
  const users = deviceUsers([node], root, 60);
  expect(users).toHaveLength(1);
  expect(users[0]).toMatchObject({ pid: 80, comm: "app ) name", parents: [79, 77], links: [node], match: { node, starttime: 100 } });
  expect(() => deviceUsers([node], join(root, "gone"))).toThrow();
});

test("a recycled pid, a closed descriptor or a different device invalidates the scan before signalling", () => {
  const { root, node, holder } = fixture();
  const path = join(holder(80), "4");
  symlinkSync(node, path);
  const [process] = deviceUsers([node], root, 60);
  if (!process) throw new Error("expected a holder");
  expect(stillHolding(process, root)).toBe(true);
  holder(80, 101);
  expect(stillHolding(process, root)).toBe(false);
  holder(80);
  unlinkSync(path);
  expect(stillHolding(process, root)).toBe(false);
  symlinkSync("/dev/null", path);
  expect(stillHolding(process, root)).toBe(false);
  expect(stillHolding({ ...process, match: undefined }, root)).toBe(false);
});

function harness() {
  const requests: Request[] = [];
  const workers: ReaderWorker[] = [];
  let terminated = 0;
  const reader = new ProcessReader(() => {
    const worker: ReaderWorker = {
      onmessage: null,
      onerror: null,
      postMessage: (job) => void requests.push(job),
      terminate: () => {
        terminated++;
      },
      unref() {},
    };
    workers.push(worker);
    return worker;
  });
  function reply(index: number, result: Result, worker = workers.at(-1)) {
    const request = requests[index];
    if (!request || !worker) throw new Error("reader not running");
    worker.onmessage?.(new MessageEvent<Reply>("message", { data: { id: request.id, result } }));
  }
  return { reader, requests, workers, reply, terminated: () => terminated };
}
const look: CpuLook = { processes: new Map(), hz: 100 };

test("one lazy worker, replies matched by id and a new catalog only when it changes", async () => {
  const { reader, workers, requests, reply, terminated } = harness();
  expect(workers).toHaveLength(0);
  const catalog = catalogFrom([]);
  const cpu = reader.cpu(catalog);
  const devices = reader.devices(["/dev/nvidia0"]);
  expect(workers).toHaveLength(1);
  expect(requests[0]?.scan).toEqual({ kind: "cpu", apps: catalog });
  reply(1, { kind: "devices", holders: [] });
  reply(0, { kind: "cpu", look });
  expect(await devices).toEqual([]);
  expect(await cpu).toBe(look);
  const later = reader.cpu(catalog);
  expect(requests[2]?.scan).toEqual({ kind: "cpu", apps: undefined });
  reply(2, { kind: "cpu", look });
  await later;
  const fresh = reader.cpu(catalogFrom([]));
  expect(requests[3]?.scan).toMatchObject({ kind: "cpu", apps: catalog });
  reply(3, { kind: "cpu", look });
  await fresh;
  reader.close();
  expect(terminated()).toBe(1);
  expect(clock.pending()).toBe(0);
});

test("a stuck reader releases both monitors and the new worker gets the catalog again", async () => {
  const { reader, requests, reply, workers, terminated } = harness();
  const catalog = catalogFrom([]);
  const cpu = reader.cpu(catalog);
  reply(0, { kind: "cpu", look });
  await cpu;
  const results = Promise.allSettled([reader.devices(["/dev/nvidia0"]), reader.cpu(catalog)]);
  await clock.advance(10_000);
  expect((await results).map((entry) => entry.status)).toEqual(["rejected", "rejected"]);
  expect(terminated()).toBe(1);
  const next = reader.cpu(catalog);
  expect(workers).toHaveLength(2);
  expect(requests[3]?.scan).toEqual({ kind: "cpu", apps: catalog });
  reply(2, { kind: "error", message: "late" }, workers[0]);
  reply(3, { kind: "cpu", look });
  expect(await next).toBe(look);
  reader.close();
});

test("a failed scan rejects, close rejects pending and subsequent calls, and nothing is restarted", async () => {
  const { reader, workers, reply } = harness();
  const devices = reader.devices(["/dev/dri/card0"]);
  reply(0, { kind: "error", message: "no /proc" });
  await expect(devices).rejects.toThrow("no /proc");
  const pending = reader.cpu();
  reader.close();
  await expect(pending).rejects.toThrow("closed");
  await expect(reader.cpu()).rejects.toThrow("closed");
  expect(workers).toHaveLength(1);
  expect(clock.pending()).toBe(0);
});

test("a worker error rejects outstanding reads and a late error cannot stop its replacement", async () => {
  const { reader, workers, reply, terminated } = harness();
  const first = reader.devices(["/dev/nvidia0"]);
  const crashed = workers[0];
  if (!crashed) throw new Error("reader not started");
  const error = new ErrorEvent("error", { message: "worker failed" });
  crashed.onerror?.(error);
  await expect(first).rejects.toThrow("worker failed");
  expect(terminated()).toBe(1);
  const next = reader.cpu();
  crashed.onerror?.(error);
  reply(1, { kind: "cpu", look });
  expect(await next).toBe(look);
  expect(terminated()).toBe(1);
  reader.close();
});
