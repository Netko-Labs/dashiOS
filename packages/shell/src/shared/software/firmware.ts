/** Firmware is checked from Packages only on request. The applet that
 * opened this page does not see the inventory or choose what to update. */
import { isRecord } from "@dashi/shape";
import { type Runner, run } from "./lib/run.ts";

const FWUPD = "/usr/bin/fwupdmgr";
const query = [FWUPD, "--json", "--no-unreported-check", "--no-remote-check", "--no-metadata-check", "--no-authenticate"];
const DEVICE = /^[0-9a-f]{40}$/i;
export interface FirmwareDevice {
  id: string;
  name: string;
  current: string | null;
  next: string | null;
}
export interface FirmwareCheck {
  devices: FirmwareDevice[];
  cached: boolean;
}

function label(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim() || /\p{C}/u.test(raw)) return null;
  return raw.trim().slice(0, 160);
}

export function firmwareDevices(output: string): FirmwareDevice[] {
  const answer: unknown = JSON.parse(output);
  if (!isRecord(answer) || !Array.isArray(answer.Devices) || answer.Devices.length > 512) throw new Error("Invalid firmware list.");
  const devices = new Map<string, FirmwareDevice>();
  for (const raw of answer.Devices) {
    if (!isRecord(raw) || typeof raw.DeviceId !== "string" || !DEVICE.test(raw.DeviceId) || !Array.isArray(raw.Releases)) throw new Error("Invalid update.");
    const latest: unknown = raw.Releases[0];
    if (latest === undefined) continue;
    if (!isRecord(latest)) throw new Error("Invalid firmware version.");
    devices.set(raw.DeviceId, { id: raw.DeviceId, name: label(raw.Name) ?? "Device firmware", current: label(raw.Version), next: label(latest.Version) });
  }
  return [...devices.values()];
}

/** Refresh metadata with fwupd's normal cache age. Keep an offline result
 * distinguishable from a successful refresh, including an empty result. */
export async function firmwareUpdates(execute: Runner = run): Promise<FirmwareCheck> {
  const refresh = await execute([...query, "refresh"], { timeoutMs: 60_000 });
  const report = await execute([...query, "get-updates"], { timeoutMs: 30_000, keep: 4 * 1024 * 1024 });
  if (report.code !== 0 && report.code !== 2) throw new Error("Could not check firmware.");
  const devices = firmwareDevices(report.output);
  return { devices, cached: refresh.code !== 0 && refresh.code !== 2 };
}

/** One known device, with fwupd's interactive prompts, policy and power
 * checks. Never skip warnings, agree to updates or ask to reboot here. */
export function firmwareInstaller(id: string): string[] {
  if (!DEVICE.test(id)) throw new Error("Invalid device identifier.");
  return [FWUPD, "--no-unreported-check", "--no-reboot-check", "update", id];
}
