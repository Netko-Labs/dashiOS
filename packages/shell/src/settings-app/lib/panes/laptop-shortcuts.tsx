/** Quick choices and reset share the launcher's keys. Only settings and the
 * launcher write them. Neither an applet nor a portable profile can do so. */
import { PopUpButton } from "@dashi/ui";
import { KERNEL_KEYSYMS } from "../../../laptop/keysyms.ts";
import type { Laptop } from "../../../laptop/start.ts";
import { useLaptop } from "../../../laptop/store.ts";
import { SPECIAL_KEYS } from "../../../launcher/person-keys.ts";
import { Caption, Group } from "../../../shared/cards/index.ts";
import { openAppletLink } from "../../../shared/links/applet-link.ts";
import { useSettings } from "../../hooks.ts";
import type { SettingsStore } from "../../store.ts";
import { Row as Item } from "../row.tsx";

const KEYS = [
  { role: "rog", label: "ROG key", standard: "Battery settings" },
  { role: "lighting", label: "Keyboard light key", standard: "Cycle brightness" },
  { role: "micMute", label: "Microphone key", standard: "Mute microphone" },
] as const;
const QUICK = [
  { label: "ASUS Control", value: openAppletLink("dev.netko.asus") },
  { label: "Settings", value: "dashi://dashi/settings" },
  { label: "Select screenshot area", value: "dashi://dashi/screenshot-area" },
  { label: "Clipboard history", value: "dashi://clipboard/history" },
  { label: "Lock screen", value: "dashi://dashi/lock-screen" },
];

export function LaptopShortcuts({ laptop, settings }: { laptop: Laptop; settings: SettingsStore }) {
  const machine = useLaptop(laptop.store);
  const keys = useSettings(settings).data.launcher.keys ?? {};
  const rows: Array<{ label: string; role: string; standard: string; when: string }> = KEYS.flatMap((row) => {
    const key = machine.hotkeys?.[row.role];
    const when = key ? KERNEL_KEYSYMS[key] : undefined;
    if (!when || !Object.hasOwn(SPECIAL_KEYS, when)) return [];
    return [{ ...row, when }];
  });
  if (!rows.length) return null;
  if (machine.model === "GA403WR")
    rows.push(
      { label: "Volume down key", role: "volumeDown", when: "XF86AudioLowerVolume", standard: "Turn volume down" },
      { label: "Volume up key", role: "volumeUp", when: "XF86AudioRaiseVolume", standard: "Turn volume up" },
    );
  const save = (when: string, address: string) => {
    const next = { ...keys };
    if (address) next[when] = address;
    else delete next[when];
    settings.patch("launcher", { keys: Object.keys(next).length ? next : undefined });
  };
  return (
    <>
      <Caption above>Laptop keys</Caption>
      <Group testID="laptop-shortcuts">
        {rows.map((row) => {
          const current = keys[row.when] ?? "";
          const custom = current && !QUICK.some((item) => item.value === current);
          const choices = QUICK.filter((item) => item.value === current || !Object.entries(keys).some(([k, v]) => v === item.value && k !== row.when));
          const options = [{ value: "", label: row.standard }, ...choices, ...(custom ? [{ value: current, label: "Launcher shortcut" }] : [])];
          return (
            <Item label={row.label} key={row.role}>
              <PopUpButton testID={`shortcut:${row.role}`} options={options} value={current} onChange={(address) => save(row.when, address)} />
            </Item>
          );
        })}
      </Group>
      <Caption>
        For another command, select it in the launcher and choose Set shortcut. Press a laptop key, then Return. Matching keys on other keyboards use the same
        shortcut.
      </Caption>
    </>
  );
}
