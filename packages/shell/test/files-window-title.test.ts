/** A Files window is named by its place (decisions.md D1101): the taskbar's pictures and the switcher tell two apart. */

import { expect, test } from "bun:test";
import { folderAt, locationTitle } from "../src/shared/file-browser/location.ts";

test("the home folder is Home, as the sidebar and the path call it; any other folder its own name", () => {
  expect(locationTitle(folderAt("/home/alexk"), "/home/alexk")).toBe("Home");
  expect(locationTitle(folderAt("/home/alexk/Documents"), "/home/alexk")).toBe("Documents");
  expect(locationTitle(folderAt("/"), "/home/alexk")).toBe("Computer");
});
