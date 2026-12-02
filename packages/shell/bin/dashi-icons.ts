#!/usr/bin/env bun
/**
 * dashi-icons: Dashi's `.dashicon` files (shell/icons/, design.html IC-4) checked, and baked into the installed icon
 * theme GTK and Qt apps read.
 *
 *   bun bin/dashi-icons.ts check
 *   bun bin/dashi-icons.ts bake --out <dir> --raster <dashi-icons-raster>
 *
 * `check` runs NY-C1 to NY-C6 over every file and exits 1 when one fails. `bake` writes `<dir>/hicolor/<n>x<n>/apps/
 * <id>.png` for every size the theme fills (THEME_SIZES) and `<dir>/hicolor/symbolic/apps/<id>-symbolic.svg`; the PNGs
 * are drawn by `dashi-icons-raster` (crates/dashi-icons: resvg, as the Metal host draws them). spin/build-rpms runs it
 * into vendor/icons, which the dashi package installs.
 */

import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { checkDashicon, dashicon, ICONS_DIR, iconKeys, symbolicPath, themeJobs } from "../src/shared/icons/index.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string" }, raster: { type: "string" } },
});

function check(): number {
  let failed = 0;
  for (const key of iconKeys()) {
    const icon = dashicon(key);
    if (!icon) {
      console.log(`${key}: cannot be read (above)`);
      failed++;
      continue;
    }
    for (const result of checkDashicon(icon)) {
      if (result.level === "pass") continue;
      console.log(`${key} ${result.id} ${result.level}: ${result.message}`);
      if (result.level === "fail") failed++;
    }
  }
  console.log(`dashi-icons: ${iconKeys().length} icons, ${failed} failing`);
  return failed > 0 ? 1 : 0;
}

async function bake(out: string, raster: string): Promise<number> {
  const work = mkdtempSync(join(tmpdir(), "dashi-icons-bake-"));
  try {
    const lines: string[] = [];
    let count = 0;
    for (const key of iconKeys()) {
      const icon = dashicon(key);
      if (!icon) return 1;
      for (const job of themeJobs(icon)) {
        const svg = join(work, `${count++}.svg`);
        writeFileSync(svg, job.svg);
        lines.push(`${svg}\t${join(out, job.png)}\t${job.px}`);
      }
      const symbolic = join(out, symbolicPath(icon));
      mkdirSync(dirname(symbolic), { recursive: true });
      copyFileSync(join(ICONS_DIR, `${key}.dashicon`, "symbolic.svg"), symbolic);
    }
    const run = Bun.spawn([raster], { stdin: new Blob([`${lines.join("\n")}\n`]), stdout: "inherit", stderr: "inherit" });
    return await run.exited;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const command = positionals[0];
if (command === "check") process.exit(check());
if (command === "bake" && values.out && values.raster) process.exit(await bake(resolve(values.out), resolve(values.raster)));
console.error("usage: dashi-icons check | dashi-icons bake --out <dir> --raster <dashi-icons-raster>");
process.exit(2);
