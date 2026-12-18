import { expect, test } from "bun:test";
import { categoryOf } from "../src/shared/files/index.ts";
import { settleClaim } from "../src/shared/files/sniff.ts";

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

test("Markdown is text (lavender lines), TypeScript is code (IC-2)", () => {
  expect(categoryOf("text/markdown")).toBe("text");
  expect(categoryOf("text/x-typescript")).toBe("code");
  expect(categoryOf("application/json")).toBe("code");
});

test("a .ts is typed by its content: text that isn't XML is TypeScript; a Linguist file and a video stay what they are", () => {
  expect(settleClaim("text/vnd.trolltech.linguist", bytes("export const portal = 1;\n"))).toBe("text/x-typescript");
  expect(settleClaim("video/mp2t", bytes("import { x } from './y';\n"))).toBe("text/x-typescript");
  expect(settleClaim("text/vnd.trolltech.linguist", bytes('<?xml version="1.0"?><TS version="2.1">'))).toBeNull();
  expect(settleClaim("video/mp2t", new Uint8Array([0x47, 0x40, 0x00, 0x10, 0, 0, 0xb0, 0x0d, 0, 1, 0xc1]))).toBeNull();
  expect(settleClaim("text/plain", bytes("export {}"))).toBeNull();
});
