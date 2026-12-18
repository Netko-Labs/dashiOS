/** The check is opt-in and separate from background software refresh.
 * Terminal holds the interactive installer independently of this window. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Button, Group } from "@dashi/ui";
import { useState } from "react";
import { type FirmwareCheck, type FirmwareDevice, firmwareInstaller, firmwareUpdates } from "../../../src/shared/software/index.ts";
import { ItemRow, ROW } from "./item-row.tsx";
import { AppIcon } from "./parts.tsx";

function firmwareSummary(result: FirmwareCheck | null): string {
  if (!result) return "Check supported devices for BIOS and firmware updates.";
  const source = result.cached ? "Using saved information. " : "";
  if (!result.devices.length) return `${source}No updates listed by fwupd for supported devices.`;
  return `${source}Connect power. Review each update in Terminal before installing.`;
}

function FirmwareRow({ device, index }: { device: FirmwareDevice; index: number }) {
  const [opened, setOpened] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const versions = [device.current, device.next].filter(Boolean).join(" → ");
  const review = () => {
    if (opened) return;
    try {
      const terminal = join(import.meta.dir, "../../terminal/main.tsx");
      const child = Bun.spawn([process.execPath, terminal, "-e", ...firmwareInstaller(device.id)], { stdin: "ignore", stdout: "ignore", stderr: "inherit" });
      setOpened(true);
      void child.exited.then(() => {
        setOpened(false);
        setMessage("Check again for the current firmware version.");
      });
      child.unref();
      setMessage("Follow the prompts in Terminal. Check again after installation.");
    } catch {
      setMessage("Terminal could not start. Check that Dashi Terminal is installed.");
    }
    setConfirm(false);
  };
  return (
    <ItemRow
      testID={`firmware:${index}`}
      icon={<AppIcon name={device.name} size={ROW.icon} />}
      name={device.name}
      summary={confirm ? "Connect power and save your work before starting the installer." : (message ?? (versions || "Firmware update available"))}
      action={
        confirm ? (
          <>
            <Button testID={`firmware-cancel:${index}`} label="Cancel" onPress={() => setConfirm(false)} />
            <Button testID={`firmware-install:${index}`} label="Install in Terminal…" onPress={review} />
          </>
        ) : (
          <Button testID={`firmware-review:${index}`} label={opened ? "In Terminal" : "Review…"} disabled={opened} onPress={() => setConfirm(true)} />
        )
      }
    />
  );
}

export function FirmwareUpdates() {
  const [result, setResult] = useState<FirmwareCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  if (process.env.DASHI_SOFTWARE_FAKE === "1" || !existsSync("/usr/bin/fwupdmgr")) return null;
  async function check() {
    if (checking) return;
    setChecking(true);
    setFailed(false);
    setResult(null);
    try {
      setResult(await firmwareUpdates());
    } catch {
      setFailed(true);
    } finally {
      setChecking(false);
    }
  }
  return (
    <Group testID="firmware-updates">
      <ItemRow
        testID="firmware-check-row"
        name="Device firmware"
        icon={<AppIcon size={ROW.icon} name="Firmware" />}
        summary={failed ? "Couldn’t read firmware updates. Check the fwupd service and try again." : firmwareSummary(result)}
        action={<Button testID="check-firmware" label={checking ? "Checking…" : "Check now"} disabled={checking} onPress={() => void check()} />}
      />
      {result?.devices.map((device, index) => (
        <FirmwareRow index={index} key={device.id} device={device} />
      ))}
    </Group>
  );
}
