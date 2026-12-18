import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { trustedComment } from "../src/catalog.ts";
import { installSignedUpdate } from "../src/cli/lib/signed-update.ts";
import { type InstallRecord, isAllowed, readInstalled } from "../src/installed.ts";
import { pack } from "../src/package.ts";
import { generateKeys, sign } from "../src/signing/minisign.ts";
import { ASUS } from "./fixtures.ts";

test("signed updates trust only the installed author and carry existing consent, revocations, source and update policy", async () => {
  const root = mkdtempSync(join(tmpdir(), "applet-signed-"));
  try {
    const source = join(root, "source");
    const dir = join(root, ASUS.id);
    mkdirSync(dir);
    mkdirSync(source);
    const next = { ...ASUS, version: "0.2.0", entry: "main.ts", permissions: ["hardware.power", "hardware.lighting", "power.mode"] };
    writeFileSync(join(source, "applet.json"), JSON.stringify(next));
    writeFileSync(join(source, "main.ts"), 'console.log("new version");');
    const { manifest, bytes, sha256 } = await pack(source);
    const author = generateKeys();
    const trusted = trustedComment(manifest, sha256);
    const signature = sign(bytes, author.secretKey, trusted);
    const install = (s = signature) => installSignedUpdate(root, bytes, s);
    expect(install).toThrow("trusted installation");
    const record: InstallRecord = {
      source: "catalog",
      authorKey: author.publicKey,
      catalog: "https://example.org/list.json",
      version: ASUS.version,
      sha256: "a".repeat(64),
      consent: [...ASUS.permissions],
      autoUpdate: false,
      withheld: ["hardware.power"],
      disabled: { reason: "off" },
    };
    const setup = (change: Partial<InstallRecord>) => {
      writeFileSync(join(dir, "applet.json"), JSON.stringify(ASUS));
      writeFileSync(join(dir, "install.json"), JSON.stringify({ ...record, ...change }));
    };
    setup({ authorKey: null });
    expect(install).toThrow("trusted installation");
    setup({ disabled: { reason: "pulled" } });
    expect(install).toThrow("Packages");
    setup({});
    expect(() => install(sign(bytes, generateKeys().secretKey, trusted))).toThrow();
    expect(() => install(sign(bytes, author.secretKey, "different file"))).toThrow("signed comment");
    expect(() => install("invalid")).toThrow();
    expect(readInstalled(root).find((x) => x.manifest.id === ASUS.id)?.record.version).toBe(ASUS.version);
    expect(install()).toEqual({ id: ASUS.id, version: next.version });
    const updated = readInstalled(root).find((x) => x.manifest.id === ASUS.id);
    if (!updated) throw new Error("Missing updated applet");
    expect(updated.record).toEqual({ ...record, source: "local", version: next.version, sha256, consent: ["hardware.power", "hardware.lighting"] });
    expect(isAllowed(updated)).toBe(false);
    expect(install).toThrow("newer");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
