/** The owner's file: what it may say, and that a mistake in it never prints the token. */

import { expect, test } from "bun:test";
import { parseConfig, socketUrl } from "../src/config.ts";

const TOKEN = "a-long-lived-token";
const file = (more: object) => JSON.stringify({ url: "http://hub.local:8123", token: TOKEN, show: [], ...more });

test("an address, a token and what to show", () => {
  const config = parseConfig(file({ show: [{ entity: "light.sofa", name: "Sofa" }] }));
  expect(config.show).toEqual([{ entity: "light.sofa", name: "Sofa" }]);
});

test("a mistake is named, the token never", () => {
  const why = (text: string): string => {
    try {
      parseConfig(text);
    } catch (error) {
      return String(error);
    }
    return "";
  };
  expect(why(file({ url: "ftp://hub" }))).toContain("url");
  expect(why(file({ show: [{ entity: "Sofa" }] }))).toContain("entity");
  for (const text of [`${file({})}}`, file({ url: 3 }), file({ show: {} }), `{"token": "${TOKEN}"`]) {
    expect(why(text)).not.toBe("");
    expect(why(text)).not.toContain(TOKEN);
  }
});

test("the hub's WebSocket is at its address, encrypted when the address is", () => {
  expect(socketUrl("http://hub.local:8123")).toBe("ws://hub.local:8123/api/websocket");
  expect(socketUrl("https://home.example/ha/")).toBe("wss://home.example/ha/api/websocket");
});
