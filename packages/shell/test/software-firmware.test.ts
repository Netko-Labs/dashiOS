import { expect, test } from "bun:test";
import { firmwareDevices, firmwareInstaller, firmwareUpdates } from "../src/shared/software/firmware.ts";

const id = "1d".repeat(20);
const board = { DeviceId: id, Name: "System Firmware", Version: "311", Serial: "private", Releases: [{ Version: "312", Uri: "ignore" }] };
const answer = (...Devices: unknown[]) => JSON.stringify({ Devices });

test("fwupd lists one newest release per device and exposes neither a serial nor an installation URI", () => {
  const one = { id, name: board.Name, current: "311", next: "312" };
  expect(firmwareDevices(answer(board, board))).toEqual([one]);
  expect(firmwareDevices(answer({ ...board, Releases: [] }))).toEqual([]);
  expect(firmwareDevices(answer({ ...board, Name: "\u001b[999m" }))[0]?.name).toBe("Device firmware");
  for (const invalid of ["--assume-yes", `${id}x`, "", `${id}\n`, "*", "all", "../firmware.cab"]) {
    expect(() => firmwareDevices(answer({ ...board, DeviceId: invalid }))).toThrow();
    expect(() => firmwareInstaller(invalid)).toThrow();
  }
  expect(() => firmwareDevices('{"Devices":null}')).toThrow();
  expect(() => firmwareDevices(answer({ ...board, Releases: [null] }))).toThrow();
  expect(firmwareInstaller(id)).toEqual(["/usr/bin/fwupdmgr", "--no-unreported-check", "--no-reboot-check", "update", id]);
});

test("the firmware check refreshes once, uses cached data offline and never starts an installer", async () => {
  const actions: string[] = [];
  const result = await firmwareUpdates(async (args) => {
    expect(args[0]).toBe("/usr/bin/fwupdmgr");
    actions.push(args.at(-1) ?? "");
    return args.at(-1) === "refresh" ? { code: 1, output: "offline" } : { code: 0, output: answer(board) };
  });
  expect(actions).toEqual(["refresh", "get-updates"]);
  expect(result.cached).toBe(true);
  expect(result.devices[0]?.id).toBe(id);
  expect(await firmwareUpdates(async () => ({ code: 2, output: answer() }))).toEqual({ cached: false, devices: [] });
  await expect(firmwareUpdates(async () => ({ code: null, output: "" }))).rejects.toThrow();
  await expect(firmwareUpdates(async () => ({ code: 0, output: "incomplete" }))).rejects.toThrow();
});
