import { describe, expect, test } from "bun:test";
import { buildDockMenu } from "../src/dock/lib/menu.ts";
import { iconPath } from "../src/shared/apps/index.ts";
import {
  coderOf,
  globMatches,
  iconChoiceKey,
  knownApp,
  knownApps,
  measureArgs,
  measureIcon,
  otherGlow,
  otherLook,
  rememberShape,
  setOtherIconsChoice,
  shapeOf,
} from "../src/shared/icons/index.ts";

const N = 64;

/** RGBA pixels with the shape `inside(x, y)` opaque in `rgb`, the rest clear. */
function pixels(inside: (x: number, y: number) => boolean, rgb: readonly [number, number, number] = [255, 113, 57]): Uint8Array {
  const out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (!inside(x + 0.5, y + 0.5)) continue;
      out.set([...rgb, 255], (y * N + x) * 4);
    }
  }
  return out;
}

describe("the measure (IC-8)", () => {
  test("art to the edges is a picture; a disc is a disc at 0.68; a plate a square; anything else free", () => {
    expect(shapeOf(pixels(() => true))?.cls).toBe("picture");
    const disc = shapeOf(pixels((x, y) => (x - 32) ** 2 + (y - 32) ** 2 <= 28 ** 2));
    expect(disc).toMatchObject({ cls: "disc", scale: 0.68 });
    // A plate is a rounded square (its box's corners clear); a sharp one has art to its box's corners.
    const rounded = (x: number, y: number): boolean => {
      const dx = Math.max(Math.abs(x - 32) - 14, 0);
      const dy = Math.max(Math.abs(y - 32) - 14, 0);
      return Math.abs(x - 32) < 26 && Math.abs(y - 32) < 26 && dx * dx + dy * dy <= 12 * 12;
    };
    expect(shapeOf(pixels(rounded))?.cls).toBe("square");
    const bar = shapeOf(pixels((x, y) => x > 4 && x < 60 && y > 26 && y < 38));
    expect(bar?.cls).toBe("free");
    // A long, thin logo grows to the globe's mass, never past the wide keyline.
    expect(bar?.scale).toBe(0.74);
    expect(shapeOf(new Uint8Array(N * N * 4))).toBeNull();
  });

  test("its box and the colour of its edge, for its lamp; a grey edge is none", () => {
    const disc = shapeOf(pixels((x, y) => (x - 32) ** 2 + (y - 32) ** 2 <= 20 ** 2));
    expect(disc?.box[0]).toBeCloseTo(12 / N, 2);
    expect(disc?.glow).toBe("#ff7139");
    expect(shapeOf(pixels((x, y) => (x - 32) ** 2 + (y - 32) ** 2 <= 20 ** 2, [128, 128, 128]))?.glow).toBeNull();
  });

  test("ImageMagick reads only PNG, SVG and XPM, from standard input under their coder, with limits", async () => {
    expect(["/a/b.png", "/a/b.SVG", "/a/b.svgz", "/a/b.xpm", "/a/b.tiff", "/a/b"].map(coderOf)).toEqual(["png", "svg", "svg", "xpm", null, null]);
    const args = measureArgs("svg");
    expect(args).toContain("svg:-[0]");
    expect(args).toContain("rgba:-");
    expect(args.slice(0, 3)).toEqual(["magick", "-limit", "memory"]);
    expect(await measureIcon("/x.png", async () => pixels(() => true))).toMatchObject({ cls: "picture" });
    expect(await measureIcon("/x.png", async () => null)).toBeNull();
  });
});

describe("Dashi's list of known apps (IC-8)", () => {
  test("the list reads whole, data only", () => {
    expect(knownApps().length).toBeGreaterThan(60);
    expect(knownApps().every((app) => app.id && app.name)).toBe(true);
  });

  test("an app is found by its Flatpak id, desktop id, window class, a pattern or its icon's name", () => {
    expect(knownApp("org.mozilla.firefox")?.name).toBe("Firefox");
    expect(knownApp("firefox.desktop")?.name).toBe("Firefox");
    expect(knownApp("steam_app_570")?.id).toBe("steam:game");
    expect(knownApp("", "/home/alexk/.local/share/icons/hicolor/48x48/apps/steam_icon_3513350.png")?.id).toBe("steam:game");
    expect(knownApp("dev.example.unknown")).toBeNull();
    expect(globMatches("org.telegram.desktop._*", "org.telegram.desktop._1")).toBe(true);
    expect(globMatches("a.b", "aXb")).toBe(false);
  });
});

describe("who decides how another app's icon is drawn (IC-8)", () => {
  const disc = { box: [0.1, 0.1, 0.9, 0.9] as const, cls: "disc" as const, scale: 0.68, glow: "#1db954" };
  const picture = { box: [0, 0, 1, 1] as const, cls: "picture" as const, scale: 0.74, glow: null };

  test("the measure: a picture as it is, cut to the squircle; anything else on glass at its mass", () => {
    setOtherIconsChoice("glass");
    rememberShape("/icons/mystery.png", disc, -1);
    rememberShape("/icons/poster.png", picture, -1);
    expect(otherLook("/icons/mystery.png")).toMatchObject({ treatment: "glass", scale: 0.68, cut: false });
    expect(otherLook("/icons/poster.png")).toMatchObject({ treatment: "as-is", cut: true });
    expect(otherLook("/icons/mystery.xpm")).toBeNull();
    expect(otherGlow("/icons/mystery.png")).toBe("#1db954");
  });

  test("the list over the measure; the person's choice for all, then for the one app, over both", () => {
    rememberShape("/icons/org.mozilla.firefox.png", picture, -1);
    // Firefox is on glass by the list, though its picture measures as art to the edges.
    expect(otherLook("/icons/org.mozilla.firefox.png", "org.mozilla.firefox")).toMatchObject({ treatment: "glass", scale: 0.74 });
    setOtherIconsChoice("as-is");
    expect(otherLook("/icons/org.mozilla.firefox.png", "org.mozilla.firefox")?.treatment).toBe("as-is");
    setOtherIconsChoice("as-is", { "org.mozilla.firefox": "glass" });
    expect(otherLook("/icons/org.mozilla.firefox.png", "org.mozilla.firefox")?.treatment).toBe("glass");
    expect(iconChoiceKey("/usr/share/icons/hicolor/48x48/apps/org.mozilla.firefox.png")).toBe("org.mozilla.firefox");
    setOtherIconsChoice("glass");
  });

  test("the Dock's menu offers the choice for another maker's app, checked as it is drawn; never for Dashi's own", () => {
    rememberShape("/icons/mystery.png", disc, -1);
    const other = { key: "mystery", app: { id: "mystery", name: "Mystery", icon: "/icons/mystery.png", exec: ["m"] }, windows: [], pinned: true };
    const rows = buildDockMenu(other).filter((row) => row.kind === "item" && row.label.startsWith("Icon"));
    expect(rows).toMatchObject([
      { label: "Icon on Glass", checked: true, action: { kind: "app-icon", icon: "/icons/mystery.png", treatment: "glass" } },
      { label: "Icon as It Is", checked: false },
    ]);
    const own = { ...other, app: { ...other.app, icon: iconPath("files") } };
    expect(buildDockMenu(own).some((row) => row.kind === "item" && row.label.startsWith("Icon"))).toBe(false);
  });
});
