/**
 * What Settings › Extensions manages: every installed applet, launcher
 * extension and widget, read from the applets folder and followed as it
 * changes, and the person's choices about each, written to its install.json
 * (installed.ts in @dashi/applet). The launcher follows the folder
 * (launcher.ts): a permission taken back is refused from that moment (the
 * proxies start again with less, or the applet starts again without it), one
 * turned off stops, one removed goes. Giving a permission back asks first,
 * as the first install did.
 */

import { existsSync, watch } from "node:fs";
import {
  appletDataRoot,
  appletsRoot,
  type InstalledApplet,
  type InstallRecord,
  type Manifest,
  removeInstalled,
  scanInstalled,
  showsOf,
  writeRecord,
} from "@dashi/applet";

/** Asks the person before a permission is given back; resolves with their answer. */
export type AskAgain = (applet: InstalledApplet, names: readonly string[]) => Promise<boolean>;

export interface ManagedOptions {
  root?: string;
  dataRoot?: string;
  /** The consent sheet, for one permission given back. */
  askAgain: AskAgain;
  /** Reads the folder; tests stand in. */
  scan?: () => InstalledApplet[];
  /** Follows the folder; returns what stops it. Tests stand in. */
  follow?: (root: string, changed: () => void) => () => void;
}

/** How long a burst of writes in the folder waits before it is read again. */
const SETTLE_MS = 150;

function followFolder(root: string, changed: () => void): () => void {
  if (!existsSync(root)) return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const watcher = watch(root, { recursive: true }, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(changed, SETTLE_MS);
    });
    return () => {
      if (timer) clearTimeout(timer);
      watcher.close();
    };
  } catch {
    return () => {};
  }
}

export class ManagedExtensions {
  private list: readonly InstalledApplet[] = [];
  private readonly listeners = new Set<() => void>();
  private stopFollowing: (() => void) | null = null;
  private readonly root: string;
  private readonly dataRoot: string;

  constructor(private readonly options: ManagedOptions) {
    this.root = options.root ?? appletsRoot();
    this.dataRoot = options.dataRoot ?? appletDataRoot();
  }

  /** Reads the folder now and whenever it changes, while someone listens. */
  subscribe = (listener: () => void): (() => void) => {
    if (this.listeners.size === 0) {
      this.read();
      this.stopFollowing = (this.options.follow ?? followFolder)(this.root, () => this.read());
    }
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      this.stopFollowing?.();
      this.stopFollowing = null;
    };
  };

  getSnapshot = (): readonly InstalledApplet[] => this.list;

  /** Reads the folder again. */
  read(): void {
    const applets = this.options.scan ? this.options.scan() : scanInstalled(this.root).applets;
    // Dashi's own first, then by name, as the pane lists them.
    this.list = [...applets].sort((a, b) => firstPartyOrder(a) - firstPartyOrder(b) || a.manifest.name.localeCompare(b.manifest.name));
    for (const listener of [...this.listeners]) listener();
  }

  /** On, or off: off, it doesn't run at all, and stays installed. One pulled from its catalog stays off. */
  setOn(id: string, on: boolean): void {
    this.change(id, (record) => {
      if (record.disabled?.reason === "pulled") return record;
      const { disabled: _disabled, ...rest } = record;
      return on ? rest : { ...rest, disabled: { reason: "off" } };
    });
  }

  /** Takes one permission back: refused from now on, without asking. */
  takeBack(id: string, name: string): void {
    this.change(id, (record) => (record.withheld?.includes(name) ? record : { ...record, withheld: [...(record.withheld ?? []), name] }));
  }

  /** Gives one back after the person says yes on the consent sheet; false when they didn't. */
  async giveBack(id: string, name: string): Promise<boolean> {
    const applet = this.find(id);
    if (!applet?.record.withheld?.includes(name)) return false;
    if (!(await this.options.askAgain(applet, [name]))) return false;
    this.change(id, (record) => {
      const withheld = (record.withheld ?? []).filter((each) => each !== name);
      const { withheld: _old, ...rest } = record;
      const consent = record.consent.includes(name) ? record.consent : [...record.consent, name];
      return { ...rest, consent, ...(withheld.length > 0 ? { withheld } : {}) };
    });
    return true;
  }

  /** Updating by itself (D327), unless a new version asks to reach more: on by default. */
  setAutoUpdate(id: string, on: boolean): void {
    this.change(id, (record) => {
      const { autoUpdate: _autoUpdate, ...rest } = record;
      return on ? rest : { ...rest, autoUpdate: false };
    });
  }

  /** Takes it off this computer; what it saved stays (Packages' Remove… can delete that too). Dashi's own can't be removed. */
  remove(id: string): void {
    const applet = this.find(id);
    if (!applet || applet.record.firstParty === true) return;
    removeInstalled(this.root, id);
    this.read();
  }

  /** Where its own files are kept. */
  dataDir(id: string): string {
    return `${this.dataRoot}/${id}`;
  }

  private find(id: string): InstalledApplet | undefined {
    return (
      this.list.find((each) => each.manifest.id === id) ??
      (this.options.scan ? undefined : scanInstalled(this.root).applets.find((each) => each.manifest.id === id))
    );
  }

  private change(id: string, next: (record: InstallRecord) => InstallRecord): void {
    const applet = this.find(id);
    if (!applet) return;
    const record = next(applet.record);
    if (record === applet.record) return;
    writeRecord(applet.dir, record);
    this.list = this.list.map((each) => (each.manifest.id === id ? { ...each, record } : each));
    for (const listener of [...this.listeners]) listener();
  }
}

const firstPartyOrder = (applet: { record: InstallRecord }): number => (applet.record.firstParty === true ? 1 : 0);

/** Where an extension shows, as the pane's filter has them. */
export type ExtensionKind = "menu-bar" | "launcher" | "widgets";

/** Every place it shows (its manifest's `shows`, else as before there was one), and widgets whenever it adds any. */
export function placesOf(manifest: Pick<Manifest, "shows" | "commands" | "controls" | "widgets">): ExtensionKind[] {
  const places = new Set<ExtensionKind>(showsOf(manifest));
  if ((manifest.widgets ?? []).length > 0) places.add("widgets");
  return [...places];
}

/** Its kind in one word, the first place it shows: a menu bar applet, a launcher extension, a widget. */
export const kindOf = (manifest: Pick<Manifest, "shows" | "commands" | "controls" | "widgets">): ExtensionKind => placesOf(manifest)[0] ?? "menu-bar";
