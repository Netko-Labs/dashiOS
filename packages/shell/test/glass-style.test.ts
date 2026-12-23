import { describe, expect, test } from "bun:test";
import { hairlineOf } from "@dashios/ui";
import { GlassSync } from "../src/glass-style.ts";
import { settle } from "./support/time.ts";

describe("GlassSync", () => {
  const compositor = (frosted: boolean) => {
    const styles: unknown[] = [];
    const clients: unknown[] = [];
    return {
      styles,
      clients,
      glassStyle: async (params: unknown) => {
        styles.push(params);
        return { frosted };
      },
      glassClients: async (params: unknown) => {
        clients.push(params);
        return {};
      },
    };
  };

  test("nothing before Dark Mode is known, then each change once", async () => {
    const fake = compositor(true);
    const sync = new GlassSync(fake);
    sync.set({ reduceTransparency: false });
    expect(fake.styles).toHaveLength(0);
    sync.set({ dark: true });
    sync.set({ dark: true });
    expect(fake.styles).toHaveLength(1);
    sync.set({ batterySaver: true });
    expect(fake.styles).toMatchObject([{ mode: "frosted" }, { mode: "xray" }]);
    await settle();
    expect(sync.frosted).toBe(true);
  });

  test("a GPU that can't frost is known to the shell", async () => {
    const sync = new GlassSync(compositor(false));
    sync.set({ dark: false });
    await settle();
    expect(sync.frosted).toBe(false);
  });

  test("apps' glass is sent when it changes", () => {
    const fake = compositor(true);
    const sync = new GlassSync(fake);
    sync.setApps(true);
    sync.setApps(true);
    sync.setApps(false);
    expect(fake.clients).toEqual([
      { others: true, deny: [] },
      { others: false, deny: [] },
    ]);
  });
});

describe("glass-style: the floors the surfaces name (GL-5, D1003)", () => {
  test("GlassSync sends a surface's floor when it names one, and the plain floor back when it names nothing", async () => {
    const styles: { floors?: unknown[] }[] = [];
    const sync = new GlassSync({
      glassStyle: async (params) => {
        styles.push(params);
        return { frosted: true };
      },
      glassClients: async () => ({}),
    });
    sync.set({ dark: true });
    sync.name("dashi.popover", [{ colour: "red", as: "words" }]);
    sync.name("dashi.popover", [{ colour: "red", as: "words" }]);
    sync.name("dashi.popover", []);
    await settle();
    expect(styles.map((style) => style.floors?.length ?? 0)).toEqual([0, 1, 0]);
  });
});

describe("glass-style: Increase contrast (D1162)", () => {
  test("GlassSync sends it again when the setting changes, and only then", async () => {
    const sent: string[] = [];
    const sync = new GlassSync({
      glassStyle: (style) => {
        sent.push(style.hairline.color);
        return Promise.resolve({ frosted: true });
      },
      glassClients: () => Promise.resolve({}),
    });
    sync.set({ dark: false });
    sync.set({ increaseContrast: true });
    sync.set({ increaseContrast: true });
    await settle();
    expect(sent).toEqual([hairlineOf(false, false).color, hairlineOf(false, true).color]);
  });
});
