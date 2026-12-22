import { describe, expect, test } from "bun:test";
import sdk from "../package.json";
import { templateFiles } from "../src/cli/lib/templates.ts";

describe("a new applet's package.json", () => {
  test("the SDK and its peers are pinned and the schema travels with the project", () => {
    const files = templateFiles("weather");
    const pkg: unknown = JSON.parse(files["package.json"] ?? "{}");
    const manifest: unknown = JSON.parse(files["applet.json"] ?? "{}");
    expect(pkg).toHaveProperty("dependencies", { "@dashios/sdk": sdk.version, ...sdk.peerDependencies });
    expect(pkg).not.toHaveProperty("overrides");
    expect(manifest).toHaveProperty("$schema", "./node_modules/@dashios/sdk/manifest.schema.json");
    expect(files["src/main.tsx"]).toContain(`from "${sdk.name}"`);
  });

  for (const [root, mirin] of [
    ["/dev/dashiOS/packages", "/dev/mirin/packages"],
    ["/usr/share/dashi/node_modules/@dashios", "/usr/share/dashi/node_modules/@mirinjs"],
  ]) {
    test(`--local overrides the whole library graph in ${root}`, () => {
      const files = templateFiles("weather", `${root}/sdk`);
      const pkg: unknown = JSON.parse(files["package.json"] ?? "{}");
      expect(pkg).toHaveProperty("overrides", {
        "@dashios/sdk": `file:${root}/sdk`,
        "@dashios/ui": `file:${root}/ui`,
        "@dashios/schema": `file:${root}/schema`,
        "@mirinjs/metal": `file:${mirin}/metal`,
        "@mirinjs/metal-ui": `file:${mirin}/metal-ui`,
      });
    });
  }
});

describe("the weather template", () => {
  // Pass 49 saw the template's made-up 21° in the bar beside Dashi's own Weather (20°): a sample says it is one.
  test("its bar label and its popover call the reading a sample", () => {
    const main = templateFiles("weather")["src/main.tsx"] ?? "";
    expect(main).toContain("const label = (state: State): string => `${shown(state)} sample`;");
    expect(main).toMatch(/^\s+label,$/m);
    expect(main).toContain("A sample reading, not the weather");
  });
});
