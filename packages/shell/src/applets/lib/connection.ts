/**
 * Each connection owns its applets. A hello must match the installed
 * manifest. The shell grants popovers, power, commands, screens and
 * controls by negotiated protocol and permissions (docs/applets.md).
 * A line too long, a flood of messages, or too many refused ones ends the
 * connection; a refused message otherwise leaves its applets as they were.
 */

import { APPLET_LIMITS, type Applet, type AppletShellMessage, type Manifest, PROTOCOL, parseAppletMessage, wireMessage } from "@dashi/applet";
import { nameApplet } from "../../apps.ts";
import type { ExtraActions, ExtraMenuRow, ExtrasStore } from "../../extras/index.ts";
import { LineBuffer } from "../../shared/io/index.ts";
import type { CommandMessage } from "../commands.ts";
import { type AppletPower, attachPower, mayChoosePower } from "../power.ts";
import { profileDialogs } from "../profile-files.ts";
import { Attached } from "./attached.ts";
import type { AppletContext, Wire } from "./connection-context.ts";
import { appletExtra, appletRows, chosen, sameManifest } from "./extra.ts";
import { PopoverSlot } from "./popover-slot.ts";
import { attachScreens, mayHearScreens } from "./screens.ts";
import { followWithheld, TAKEN_BACK } from "./withheld.ts";

/** Messages a connection may send in one second before it is cut off (a clock ticking once a second is far fewer). */
export const MAX_RATE = 30;
/** Refused messages a connection may send before it is cut off. */
export const MAX_REFUSED = 8;
/** Bytes waiting for an applet that does not read before it is cut off. */
const MAX_OUTBOX = 64 * 1024;

let serial = 0;

export class AppletConnection implements ExtraActions {
  private readonly lines = new LineBuffer();
  private readonly applets = new Map<string, Applet>();
  /** Keys in the extras store start with this; the applet's id follows. */
  private readonly prefix = `applet:${++serial}/`;
  private outbox: Uint8Array[] = [];
  private queued = 0;
  private refused = 0;
  private recent: number[] = [];
  private closed = false;
  private version = 1;
  private dev = false;
  private manifest: Manifest | null = null;
  private readonly popover: PopoverSlot;
  private readonly attached = new Attached();
  private readonly extras: ExtrasStore;
  private readonly now: () => number;
  private readonly parse: typeof parseAppletMessage;

  constructor(
    readonly pid: number,
    private readonly wire: Wire,
    context: ExtrasStore | AppletContext,
  ) {
    this.context = "put" in context ? { extras: context } : context;
    this.extras = this.context.extras;
    this.now = this.context.now ?? Date.now;
    this.parse = this.context.parse ?? parseAppletMessage;
    this.popover = new PopoverSlot({
      pid,
      context: this.context,
      isClosed: () => this.closed,
      isApplet: (id) => this.applets.has(id),
      namespace: () => `dashi.applet.${this.manifest?.id ?? "dev"}`,
      send: (message) => this.send(message),
      refuse: (error) => this.refuse(error),
    });
  }

  private readonly context: AppletContext;

  /** The manifest it said hello with (version 2), or null. */
  get identity(): Manifest | null {
    return this.manifest;
  }

  receive(chunk: Uint8Array): void {
    if (this.closed) return;
    const lines = this.lines.push(chunk);
    if (this.lines.pending > APPLET_LIMITS.line) return this.end();
    for (const line of lines) {
      if (this.closed) return;
      if (line.trim()) this.handle(line);
    }
  }

  /** The socket can take more. */
  drain(): void {
    while (!this.closed && this.outbox.length > 0) {
      const next = this.outbox[0] as Uint8Array;
      const written = Math.max(this.wire.write(next), 0);
      this.queued -= Math.min(written, next.byteLength);
      if (written < next.byteLength) {
        this.outbox[0] = next.subarray(written);
        return;
      }
      this.outbox.shift();
    }
  }

  /** The socket closed, from either side: the applets go, and so do the popover and the grant. */
  closedBySocket(): void {
    if (this.closed) return;
    this.closed = true;
    this.popover.close();
    this.attached.detachAll();
    if (this.version >= 2) void this.context.grants?.forget(this.pid).catch(() => {});
    this.extras.dropWhere((extra) => extra.key.startsWith(this.prefix));
    this.applets.clear();
  }

  activate(key: string, x: number, y: number, output?: string): void {
    const applet = this.appletOf(key);
    if (!applet) return;
    // The item again while its popover is open closes it.
    if (this.popover.id === applet.id) return this.popover.dismiss(true);
    this.popover.clicked(applet.id, x, output ?? null);
    this.send({ type: "activate", id: applet.id, x: Math.round(x), y: Math.round(y) });
  }

  /** A middle click is a primary one for an applet. */
  secondaryActivate(key: string, x: number, y: number): void {
    this.activate(key, x, y);
  }

  menu(key: string): Promise<readonly ExtraMenuRow[]> {
    const applet = this.appletOf(key);
    return Promise.resolve(applet ? appletRows(applet) : []);
  }

  choose(key: string, item: string): void {
    const applet = this.appletOf(key);
    if (applet && chosen(applet, item)) this.send({ type: "select", id: applet.id, item });
  }

  private appletOf(key: string): Applet | undefined {
    return key.startsWith(this.prefix) ? this.applets.get(key.slice(this.prefix.length)) : undefined;
  }

  private send(message: AppletShellMessage): void {
    if (this.closed) return;
    const bytes = new TextEncoder().encode(`${JSON.stringify(wireMessage(message))}\n`);
    this.outbox.push(bytes);
    this.queued += bytes.byteLength;
    if (this.queued > MAX_OUTBOX) return this.end();
    this.drain();
  }

  private handle(line: string): void {
    const now = this.now();
    this.recent = [...this.recent.filter((at) => now - at < 1000), now];
    if (this.recent.length > MAX_RATE) return this.end();
    const message = this.parse(line, undefined, this.version);
    if ("error" in message) {
      // A sandboxed applet that doesn't say who it is first is not let in.
      if (this.context.installed && this.manifest === null) return this.end();
      return this.refuse(message.error);
    }
    if (message.type !== "hello" && this.context.installed && this.manifest === null) return this.end();
    switch (message.type) {
      case "hello":
        return this.hello(message.manifest, message.dev, message.protocol);
      case "result":
      case "items":
      case "view":
      case "dismiss-view":
        return this.command(message);
      case "profile-file":
        if (!this.manifest) return this.refuse("Say hello before asking for a file.");
        return void profileDialogs.ask(this.manifest.id, message, () => this.closed).then((reply) => this.send(reply));
      case "power":
        return this.askPower(message.choice, message.plan);
      case "tree":
      case "patch":
      case "push":
      case "pop":
      case "toast":
      case "close": {
        if (!this.attached.views) return this.refuse(`${message.type}: this applet has no views`);
        const refused = this.attached.views.receive(message);
        return refused === null ? undefined : this.refuse(refused);
      }
      case "control": {
        if (this.taken("controls")) return this.refuse(`control: ${TAKEN_BACK}`);
        if (!this.attached.controls) return this.refuse("control: declare it in applet.json’s controls, with the “controls” permission");
        const { type: _type, ...update } = message;
        const refused = this.attached.controls.receive(update);
        return refused === null ? undefined : this.refuse(refused);
      }
      case "remove":
        if (this.popover.id === message.id) this.popover.dismiss(true);
        if (this.applets.delete(message.id)) this.extras.drop(this.prefix + message.id);
        return;
      case "applet": {
        const { applet } = message;
        if (!this.applets.has(applet.id) && this.applets.size >= APPLET_LIMITS.perConnection) {
          return this.refuse(`more than ${APPLET_LIMITS.perConnection} applets on one connection`);
        }
        this.applets.set(applet.id, applet);
        this.extras.put(appletExtra(this.prefix + applet.id, applet, this.dev, this.manifest?.id), this);
        return;
      }
      case "popover":
        return void this.popover.show(message.id, message);
      case "dismiss":
        if (this.popover.id === message.id) this.popover.dismiss(false);
        return;
    }
  }

  private command(message: CommandMessage): void {
    if (this.taken("launcher.commands")) return this.refuse(`${message.type}: ${TAKEN_BACK}`);
    if (!this.attached.commands) return this.refuse(`${message.type === "dismiss-view" ? "dismiss" : message.type}: this applet has no commands`);
    this.attached.commands.receive(message);
  }

  /** An ask for Automatic or a mode: a pick, as in Control Center, when its manifest says `power.mode`. */
  private askPower(choice: Parameters<AppletPower["choose"]>[0], plan?: Parameters<AppletPower["choose"]>[1]): void {
    if (!mayChoosePower(this.context.installed ?? this.manifest)) return this.refuse("power: add “power.mode” to applet.json’s permissions");
    if (this.taken("power.mode")) return this.refuse(`power: ${TAKEN_BACK}`);
    const power = this.context.power;
    if (!power) return this.refuse("power: this machine has no power modes");
    if (plan && !this.mayPlan()) return this.refuse("power: a plan also requires hardware.power");
    const refused = power.choose(choice, plan);
    if (refused !== null) this.refuse(refused);
  }

  private mayPlan(): boolean {
    return !this.taken("hardware.power") && !!(this.context.installed ?? this.manifest)?.permissions.some((p) => p.kind === "hardware" && p.scope === "power");
  }

  private hello(manifest: Manifest, dev: boolean, protocol: number): void {
    if (this.manifest !== null || this.applets.size > 0) return this.refuse("hello comes first, once");
    const installed = this.context.installed;
    if (installed && !sameManifest(manifest, installed)) {
      this.send({
        type: "error",
        message: `hello: this is not ${installed.id} ${installed.version} as installed (its id, version, permissions, commands, or controls differ)`,
      });
      return this.end();
    }
    this.manifest = manifest;
    nameApplet(manifest.id, manifest.name);
    // The older of what it speaks and what the shell does.
    this.version = Math.min(protocol, PROTOCOL);
    // A sandboxed applet is never a developer's.
    this.dev = dev && !installed;
    void this.context.grants?.register(this.pid).catch((error) => console.error("dashi-shell: applet grants:", error));
    this.send({ type: "welcome", protocol: this.version });
    // Its commands are carried out on this connection (commands.ts); an installed one's are as installed.
    if (this.version >= 3 && manifest.commands.length > 0 && this.context.commands) {
      this.attached.commands = this.context.commands.attach({
        manifest: installed ?? manifest,
        dev: this.dev,
        send: (message) => this.send(message),
        grant: (on) => this.context.grants?.set(this.pid, on) ?? Promise.resolve(),
      });
    }
    // Its commands' views (an installed one's as installed), drawn by the launcher from their trees.
    if (this.version >= 6 && manifest.commands.length > 0 && this.context.views)
      this.attached.views = this.context.views.attach({ manifest: installed ?? manifest, send: (message) => this.send(message) });
    // The power mode now, and on every change, for an applet that asked for it (an installed one as installed).
    if (this.version >= 4 && this.context.power && mayChoosePower(installed ?? manifest)) {
      this.attached.stopPower = attachPower(
        this.context.power,
        (state) => this.send({ type: "power", ...state }),
        () => this.mayPlan(),
      );
    }
    // The screens' modes, for an applet that reaches the monitors (version 7).
    if (this.version >= 7 && this.context.screens && mayHearScreens(installed ?? manifest))
      this.attached.stopScreens = attachScreens(this.context.screens, (screens) => this.send({ type: "screens", screens }));
    // Its controls (an installed one's as installed): their state comes in, presses go out.
    const declared = installed ?? manifest;
    if (this.version >= 5 && this.context.controls && declared.controls.length > 0 && declared.permissions.some((each) => each.kind === "controls")) {
      this.attached.controls = this.context.controls.attach({ manifest: declared, send: (message) => this.send(message) });
    }
    // What the person takes back from now on is let go of at once; what was taken back already, now.
    const drop = (name: string): void => this.attached.drop(name);
    this.attached.stopWithheld = this.context.withheld ? followWithheld(this.context.withheld, declared.id, drop) : null;
  }

  /** Whether the person took `name` back (an installed applet's, in Settings › Extensions). */
  private taken(name: string): boolean {
    return this.manifest !== null && (this.context.withheld?.has(this.manifest.id, name) ?? false);
  }

  private refuse(error: string): void {
    if (++this.refused > MAX_REFUSED) return this.end();
    this.send({ type: "error", message: error });
  }

  private end(): void {
    if (this.closed) return;
    this.closedBySocket();
    this.wire.terminate();
  }
}
