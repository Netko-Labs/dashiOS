/**
 * What the packages ship: the privileged helpers' systemd sandboxes
 * (scripts/check-units.ts), a %license in every spec, and Dashi's own libraries in the shell's
 * node_modules. The first needs systemd-analyze and skips where it is missing. The generated
 * license notices (spin/license-dependencies --check) are a step of `bun run check`, not a test:
 * it reads five crates' trees, which no test's 2 s can promise.
 */

import { describe, expect, test } from "bun:test";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import ui from "../../ui/package.json" with { type: "json" };

const ROOT = join(import.meta.dir, "../../..");

function run(command: string[]): { code: number; output: string } {
  const result = Bun.spawnSync(command, { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
  // null when a signal ended it (typed so since Bun 1.5).
  return { code: result.exitCode ?? -1, output: `${result.stdout}${result.stderr}` };
}

describe("systemd units", () => {
  test.skipIf(!Bun.which("systemd-analyze"))("every system unit scores 5.0 or better (scripts/check-units.ts)", () => {
    const { code, output } = run(["bun", join(ROOT, "scripts/check-units.ts")]);
    expect(output).not.toContain("FAILED");
    expect(code).toBe(0);
  });

  test("dashi-hardware.service keeps its sandbox", () => {
    const unit = readFileSync(join(ROOT, "spin/dashi-hardware/usr/lib/systemd/system/dashi-hardware.service"), "utf8");
    for (const line of [
      "NoNewPrivileges=yes",
      "ProtectSystem=strict",
      "ProtectKernelTunables=yes",
      "ReadWritePaths=/sys/class /sys/devices /sys/firmware/acpi",
      "PrivateNetwork=yes",
      "DevicePolicy=closed",
      "DeviceAllow=char-hidraw rw",
      "CapabilityBoundingSet=CAP_SYS_RAWIO CAP_DAC_OVERRIDE",
    ]) {
      expect(unit.split("\n")).toContain(line);
    }
  });

  test("dashi-logitech.service has the hidraw nodes and no capability", () => {
    const unit = readFileSync(join(ROOT, "spin/dashi-logitech/usr/lib/systemd/system/dashi-logitech.service"), "utf8").split("\n");
    for (const line of ["NoNewPrivileges=yes", "ProtectSystem=strict", "PrivateNetwork=yes", "DevicePolicy=closed", "CapabilityBoundingSet="]) {
      expect(unit).toContain(line);
    }
    expect(unit.filter((line) => line.startsWith("DeviceAllow="))).toEqual(["DeviceAllow=char-hidraw rw"]);
    expect(unit.some((line) => line.startsWith("ReadWritePaths="))).toBe(false);
  });
});

describe("the specs' shared target directory", () => {
  test("a service on dashi-device-kit refreshes it too, or Cargo links the copy another package's build left", () => {
    const crates = join(ROOT, "crates");
    const on = readdirSync(crates).filter((name) => {
      const manifest = join(crates, name, "Cargo.toml");
      return existsSync(manifest) && /^dashi-device-kit = /m.test(readFileSync(manifest, "utf8"));
    });
    expect(on.sort()).toEqual(["dashi-hardware", "dashi-logitech"]);
    for (const name of on) {
      const spec = readFileSync(join(ROOT, `spin/rpm/${name}.spec`), "utf8");
      expect(spec.split("\n")).toContain(`touch crates/${name}/src/main.rs crates/dashi-device-kit/src/lib.rs`);
    }
  });
});

describe("licenses", () => {
  test("every spec ships a %license", () => {
    const dir = join(ROOT, "spin/rpm");
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".spec"))) {
      expect(readFileSync(join(dir, file), "utf8"), file).toMatch(/^%license /m);
    }
  });

  test("dashi bundles only MIT code now the AI SDKs are gone, and its License: says so", () => {
    const spec = readFileSync(join(ROOT, "spin/rpm/dashi.spec"), "utf8");
    expect(spec).toMatch(/^License:\s+MIT$/m);
    const bundled = readFileSync(join(ROOT, "spin/vendored-modules"), "utf8");
    expect(bundled).not.toMatch(/anthropic|openai/);
  });
});

describe("Dashi's own libraries", () => {
  /** The `@dashios/*` packages `names` depend on, and theirs, by the packages' own package.json. */
  function needed(names: string[], dirs: Map<string, string>): Set<string> {
    const found = new Set<string>();
    const queue = [...names];
    for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
      const dir = dirs.get(name);
      if (!dir) throw new Error(`no package is named ${name}`);
      const manifest: unknown = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
      const dependencies = typeof manifest === "object" && manifest && "dependencies" in manifest ? manifest.dependencies : {};
      for (const each of Object.keys(dependencies ?? {}).filter((key) => key.startsWith("@dashios/"))) {
        if (!found.has(each)) queue.push(each);
        found.add(each);
      }
    }
    return found;
  }

  test("spin/build-rpms ships every @dashios/* the shell and the greeter import", () => {
    const script = readFileSync(join(ROOT, "spin/build-rpms"), "utf8");
    // The rule build-rpms names its libraries by, run as it runs it.
    const rule = /library=\$\(sed -n '([^']+)' "\$dir\/package\.json"\)/.exec(script)?.[1];
    expect(rule).toBeDefined();
    const dirs = new Map<string, string>();
    const shipped = new Set<string>();
    for (const entry of readdirSync(join(ROOT, "packages"))) {
      const dir = join(ROOT, "packages", entry);
      if (!existsSync(join(dir, "package.json"))) continue;
      const manifest: unknown = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
      const name = entry === "shell" || entry === "greeter" ? `@dashi/${entry}` : `@dashios/${entry}`;
      expect(manifest).toHaveProperty("name", name);
      dirs.set(name, dir);
      const library = run(["sed", "-n", rule ?? "", join(dir, "package.json")]).output.trim();
      if (library) shipped.add(`@dashios/${library}`);
    }
    const wanted = needed(["@dashi/shell", "@dashi/greeter"], dirs);
    expect(wanted.has("@dashios/schema")).toBe(true);
    expect(wanted.has("@dashios/sdk")).toBe(true);
    for (const name of wanted) expect([...shipped], name).toContain(name);
  });

  test("the RPM vendors the same Metal releases that the shell and UI pin", () => {
    const script = readFileSync(join(ROOT, "spin/build-rpms"), "utf8");
    const check = script.match(/for package in metal metal-ui; do\n([\s\S]*?) {2}mkdir -p "\$modules\/@mirinjs/)?.[1];
    if (!check) throw new Error("missing Metal version check in build-rpms");
    const stage = mkdtempSync(join(tmpdir(), "metal-versions-"));
    try {
      const verify = (): number => run(["bash", "-ec", `src=$PWD; stage=$1; for package in metal metal-ui; do\n${check}done`, "check", stage]).code;
      for (const name of ["metal", "metal-ui"] as const) {
        const dir = join(stage, "mirin/packages", name);
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, "package.json"), JSON.stringify({ version: ui.dependencies[`@mirinjs/${name}`] }));
      }
      expect(verify()).toBe(0);
      writeFileSync(join(stage, "mirin/packages/metal/package.json"), JSON.stringify({ version: "0.0.0-mismatch" }));
      expect(verify()).toBe(1);
    } finally {
      rmSync(stage, { recursive: true, force: true });
    }
  });
});

describe("dashi-release", () => {
  const files = ["usr/lib/os-release", "usr/lib/dashi-release"];

  /** fill-version run on a copy of the package's files, as the spec runs it; the files filled. */
  function filled(snapshot: string): Record<string, string> {
    const root = mkdtempSync(join(tmpdir(), "dashi-release-"));
    try {
      for (const file of files) {
        mkdirSync(dirname(join(root, file)), { recursive: true });
        copyFileSync(join(ROOT, "spin/dashi-release", file), join(root, file));
      }
      const { code, output } = run([join(ROOT, "spin/dashi-release/fill-version"), snapshot, root]);
      expect(output).toBe("");
      expect(code).toBe(0);
      return Object.fromEntries(files.map((file) => [file, readFileSync(join(root, file), "utf8")]));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  test("the files hold no version of their own (0.7's package said 0.4)", () => {
    for (const file of files) expect(readFileSync(join(ROOT, "spin/dashi-release", file), "utf8")).not.toMatch(/\b\d+\.\d+ (beta|\(beta\))/);
    expect(readFileSync(join(ROOT, "spin/rpm/dashi-release.spec"), "utf8")).toContain("./fill-version '%{dashi_snapshot}' %{buildroot}");
  });

  test("a beta build names its version and stage", () => {
    const out = filled("0.7.0~beta.20261111.015155.6c1d6fa");
    const osRelease = out["usr/lib/os-release"] ?? "";
    expect(osRelease).toContain('VERSION="0.7 beta"\n');
    expect(osRelease).toContain('PRETTY_NAME="Dashi 0.7 beta"\n');
    expect(osRelease).toContain('DASHI_BUILD="0.7.0~beta.20261111.015155.6c1d6fa"\n');
    expect(out["usr/lib/dashi-release"]).toBe("Dashi release 0.7 (beta)\n");
    for (const text of Object.values(out)) expect(text).not.toContain("@DASHI_");
  });

  test("a release build names its version alone", () => {
    const out = filled("0.9.0");
    expect(out["usr/lib/os-release"]).toContain('VERSION="0.9"\n');
    expect(out["usr/lib/dashi-release"]).toBe("Dashi release 0.9\n");
  });
});
