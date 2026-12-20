/**
 * About (docs/tv/design.md, "Settings"; decisions.md D1763): the TV's name, Dashi's version, the computer, its memory
 * and storage, read when Settings opens, and Restart on a second Center.
 */

import { readFileSync } from "node:fs";
import type { TvSetting } from "@dashi/ui/tv";
import { type AboutInfo, formatMemory, formatStorage, versionLine } from "../../../shared/machine/index.ts";
import { type Part, Said } from "./part.ts";

export interface AboutNeeds {
  /** What the desktop's About shows (shared/machine). */
  about: () => Pick<AboutInfo, "version" | "os" | "hostname" | "memory" | "disk">;
  /** "Apple Mac mini (M2, 2023)"; null when the firmware doesn't say. */
  model: () => string | null;
  restart: () => void;
}

const read = (path: string): string | null => {
  try {
    return readFileSync(path, "utf8").replaceAll("\0", "").trim() || null;
  } catch {
    return null;
  }
};

/** The computer's name as its firmware gives it: the device tree's model on ARM, the DMI vendor and product elsewhere. */
export function computerModel(readText: (path: string) => string | null = read): string | null {
  const tree = readText("/proc/device-tree/model");
  if (tree) return tree;
  const product = readText("/sys/class/dmi/id/product_name");
  const vendor = readText("/sys/class/dmi/id/sys_vendor");
  if (!product) return null;
  return vendor && !product.toLowerCase().startsWith(vendor.toLowerCase()) ? `${vendor} ${product}` : product;
}

export class AboutPart implements Part {
  private info: ReturnType<AboutNeeds["about"]> | null = null;
  private model: string | null = null;
  private restarting = false;
  private readonly said = new Said();

  constructor(private readonly needs: AboutNeeds) {}

  subscribe = (listener: () => void): (() => void) => this.said.subscribe(listener);

  async refresh(): Promise<void> {
    this.restarting = false;
    this.said.clear();
    this.info = this.needs.about();
    this.model = this.needs.model();
    this.said.tell();
  }

  lines(): readonly TvSetting[] {
    const info = this.info;
    const lines: TvSetting[] = info
      ? [
          { id: "about-name", name: "Name", words: info.hostname, acts: false },
          { id: "version", name: "Dashi", words: versionLine(info).replace(/^Version /, ""), acts: false },
          ...(this.model ? [{ id: "about-model", name: "Computer", words: this.model, acts: false }] : []),
          { id: "about-memory", name: "Memory", words: formatMemory(info.memory), acts: false },
          ...(info.disk
            ? [{ id: "about-disk", name: "Storage", words: `${formatStorage(info.disk.free)} free of ${formatStorage(info.disk.total)}`, acts: false }]
            : []),
        ]
      : [];
    lines.push({ id: "restart", name: "Restart", words: "", note: "Center twice restarts the TV", acts: true, asks: true });
    return lines.map((line) => this.said.over(line));
  }

  step(id: string): boolean {
    if (id !== "restart") return false;
    if (!this.restarting) {
      this.restarting = true;
      this.said.set("restart", "Center again restarts it");
    } else {
      this.said.set("restart", "Restarting…");
      this.needs.restart();
    }
    return true;
  }
}
