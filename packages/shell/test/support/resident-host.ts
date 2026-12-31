import type { NativeEvent, NativeHostOptions, NativeHostTransport, NativeWindowOptions } from "@mirinjs/metal";

/** Hosts that record what the shell asks of them, in order. */
export function fakeHosts() {
  const hosts: {
    options: NativeHostOptions;
    lines: string[];
    simulated: unknown[];
    windows: NativeWindowOptions[];
    emit(event: { type: string; nodeId: string }): void;
    die(): void;
    paint(): void;
  }[] = [];
  const spawn = (_binary: string, options: NativeHostOptions): NativeHostTransport => {
    const lines: string[] = [];
    const simulated: unknown[] = [];
    const windows: NativeWindowOptions[] = [];
    const listeners: ((event: NativeEvent) => void)[] = [];
    const closers: (() => void)[] = [];
    hosts.push({
      options,
      lines,
      simulated,
      windows,
      emit: (event) => {
        for (const listener of listeners) listener(event as NativeEvent);
      },
      paint: () => {
        const last = lines.at(-1);
        const nodeId = last?.match(/"id":"(\d+)"[^{}]*"onLayout":true/)?.[1];
        if (!nodeId) throw new Error(`expected a fresh root: ${last}`);
        for (const listener of listeners) listener({ type: "resize", nodeId, bounds: { x: 0, y: 0, width: 620, height: 520 } });
      },
      die: () => {
        for (const closer of closers) closer();
      },
    });
    const host = {
      send: (tree: string) => lines.push(tree.startsWith('{"hide"') ? "hide" : `tree ${tree}`),
      hide: () => lines.push("hide"),
      onEvent: (listener: (event: NativeEvent) => void) => listeners.push(listener),
      onClose: (listener: () => void) => closers.push(listener),
      onExit() {},
      simulate(input: unknown) {
        simulated.push(input);
      },
      close: () => lines.push("close"),
      onToplevel() {},
      toplevel() {},
      unlock() {},
      setTitle() {},
      setSize() {},
      setMinSize() {},
      setExclusiveZone() {},
      setReduceMotion() {},
      setCaretBlink() {},
      open: (window: NativeWindowOptions) => {
        windows.push(window);
        lines.push(`open ${window.title}`);
      },
    };
    return host as NativeHostTransport;
  };
  return { hosts, spawn };
}
