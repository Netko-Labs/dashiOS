// About This Computer (the Mochi set's about-*.png; decisions.md D832, D1064): "DashiOS 0.10.0", then the machine
// in plain lines, each read from it, a line left out when its fact isn't known.

import { expect, test } from "bun:test";
import { computerLines, productName, shortProcessor } from "../src/menus/lib/computer.ts";
import { computerInfo } from "../src/menus/lib/wiring.tsx";

const laptop = {
  hostname: "Alex’s laptop",
  processor: { model: "AMD Ryzen 7 8845HS w/ Radeon 780M Graphics", threads: 16 },
  memory: 32 * 2 ** 30 - 400 * 2 ** 20,
  gpus: ["AMD Radeon 780M Graphics"],
  disk: { total: 1e12, free: 612e9 },
  base: "Fedora Linux 44",
};

test("the name with its version, never v1 or Mochi in 0.x (D832)", () => {
  expect(productName("0.10.0")).toBe("DashiOS 0.10.0");
  expect(computerInfo({}, { ...laptop, version: "0.10.0", os: null, kernel: "6.18" }).title).toBe("DashiOS 0.10.0");
});

test("a processor's name as the frame says it", () => {
  expect(shortProcessor("AMD Ryzen 7 8845HS w/ Radeon 780M Graphics")).toBe("AMD Ryzen 7 8845HS");
  expect(shortProcessor("Intel Core i7-1165G7 @ 2.80GHz")).toBe("Intel Core i7-1165G7");
  expect(shortProcessor("AMD Ryzen 7 5800X 8-Core Processor")).toBe("AMD Ryzen 7 5800X");
  expect(shortProcessor("QEMU Virtual CPU version 2.5+")).toBe("QEMU Virtual CPU version 2.5+");
});

test("the machine in the frame's order", () => {
  expect(computerLines(laptop)).toEqual([
    "Alex’s laptop",
    "AMD Ryzen 7 8845HS · 16 threads",
    "32 GB memory · AMD Radeon 780M Graphics",
    "1 TB storage, 612 GB available",
    "Based on Fedora Linux 44",
  ]);
});

test("a fact that isn't known leaves its line out, never made up (SE-3)", () => {
  expect(computerLines({ hostname: "dashi", processor: null, memory: 8 * 2 ** 30, gpus: [], disk: null, base: null })).toEqual(["dashi", "8 GB memory"]);
});

test("the picture is the wallpaper in use, in the mode showing", () => {
  const info = computerInfo({ wallpaperPicture: (dark) => (dark ? "/dark.webp" : "/light.webp") }, { ...laptop, version: "0.10.0", os: null, kernel: "6.18" });
  expect([info.picture(false), info.picture(true)]).toEqual(["/light.webp", "/dark.webp"]);
  expect(computerInfo({}, { ...laptop, version: "0.10.0", os: null, kernel: "6.18" }).picture(true)).toBeNull();
});
