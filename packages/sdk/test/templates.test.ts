import { describe, expect, test } from "bun:test";
import sdk from "../package.json";
import { sdkPaths, templateFiles } from "../src/cli/lib/templates.ts";

describe("sdkPaths", () => {
  test("a checkout: the UI packages beside the SDK, mirin beside Dashi", () => {
    expect(sdkPaths("/home/alexk/Developer/dashiOS/packages/sdk")).toEqual({
      sdk: "/home/alexk/Developer/dashiOS/packages/sdk",
      ui: "/home/alexk/Developer/dashiOS/packages/ui",
      metal: "/home/alexk/Developer/mirin/packages/metal",
      schema: "/home/alexk/Developer/dashiOS/packages/schema",
    });
  });

  test("installed: the packages under /usr/share/dashi/node_modules, by their names", () => {
    expect(sdkPaths("/usr/share/dashi/node_modules/@dashi/sdk")).toEqual({
      sdk: "/usr/share/dashi/node_modules/@dashi/sdk",
      ui: "/usr/share/dashi/node_modules/@dashi/ui",
      metal: "/usr/share/dashi/node_modules/@mirinjs/metal",
      schema: "/usr/share/dashi/node_modules/@dashi/schema",
    });
  });

  test("by default, this checkout's own SDK", () => {
    expect(sdkPaths().sdk.endsWith("packages/sdk")).toBe(true);
  });
});

describe("a new applet's package.json", () => {
  test("the generated applet imports the same SDK the manifest and dependencies point to", () => {
    const paths = sdkPaths();
    const files = templateFiles("weather", paths);
    const pkg: unknown = JSON.parse(files["package.json"] ?? "{}");
    const manifest: unknown = JSON.parse(files["applet.json"] ?? "{}");
    expect(pkg).toHaveProperty(["dependencies", sdk.name], `file:${paths.sdk}`);
    expect(pkg).toHaveProperty(["dependencies", "@dashi/ui"], `file:${paths.ui}`);
    expect(pkg).toHaveProperty(["dependencies", "@mirinjs/metal"], `file:${paths.metal}`);
    expect(manifest).toHaveProperty("$schema", `${paths.sdk}/manifest.schema.json`);
    expect(files["src/main.tsx"]).toContain(`from "${sdk.name}"`);
  });

  // A new applet depends on the SDK by path, outside Dashi's workspace, where a `workspace:` dependency
  // of the SDK's fails `bun install` ("Workspace dependency not found"), in a checkout and installed.
  test("says by path where each of the SDK's workspace dependencies is", () => {
    const paths = sdkPaths("/home/alexk/Developer/dashiOS/packages/sdk");
    const parsed: unknown = JSON.parse(templateFiles("weather", paths)["package.json"] ?? "{}");
    const overrides = typeof parsed === "object" && parsed && "overrides" in parsed ? parsed.overrides : {};
    const workspace = Object.entries(sdk.dependencies).filter(([, spec]) => spec.startsWith("workspace:"));
    expect(workspace.length).toBeGreaterThan(0);
    for (const [name] of workspace) expect(overrides).toHaveProperty([name], `file:${paths.schema}`);
  });
});

describe("the weather template", () => {
  // Pass 49 saw the template's made-up 21° in the bar beside Dashi's own Weather (20°): a sample says it is one.
  test("its bar label and its popover call the reading a sample", () => {
    const main = templateFiles("weather", sdkPaths("/home/alexk/Developer/dashiOS/packages/sdk"))["src/main.tsx"] ?? "";
    expect(main).toContain("const label = (state: State): string => `${shown(state)} sample`;");
    expect(main).toMatch(/^\s+label,$/m);
    expect(main).toContain("A sample reading, not the weather");
  });
});
