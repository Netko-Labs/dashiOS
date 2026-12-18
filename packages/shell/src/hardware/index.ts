export { type HardwareApi, hardwareClient, shadowHardware } from "./client.ts";
export type { Hotkeys, Knob, KnobValue, Machine } from "./describe.ts";
export { detectLaptop } from "./laptop.ts";
export { type MiceApi, type MouseButtonEvent, miceClient, parseButton } from "./mice.ts";
export { type MonitorsApi, monitorsClient, shadowMonitors } from "./monitors.ts";
