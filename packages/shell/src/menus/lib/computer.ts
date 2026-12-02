/**
 * What About This Computer says (the Mochi set's about-*.png; decisions.md D832, D1064): "DashiOS 0.10.0", then the
 * machine in plain lines, each a fact read from it as Settings › About reads it, a line left out when its fact isn't
 * known (SE-3: never made up): its name, the processor and its threads, the memory and the graphics, the storage and
 * what is free, and the system it is based on.
 */

import { type AboutInfo, formatMemory, formatStorage } from "../../shared/machine/index.ts";

/** The product's name with its version, where it names itself (design.html "Name and mark"). */
export const productName = (version: string): string => `DashiOS ${version}`;

/** A processor's name as the frame says it: "AMD Ryzen 7 8845HS w/ Radeon 780M Graphics" → "AMD Ryzen 7 8845HS". */
export function shortProcessor(model: string): string {
  return model
    .replace(/\s+w\/\s.*$/i, "")
    .replace(/\s+@\s.*$/, "")
    .replace(/\s+with\s+Radeon.*$/i, "")
    .replace(/\s+(?:\d+-Core|Processor)\b.*$/i, "")
    .trim();
}

/** The lines under the name, in the frame's order. */
export function computerLines(info: Pick<AboutInfo, "hostname" | "processor" | "memory" | "gpus" | "disk" | "base">): string[] {
  const lines: string[] = [];
  if (info.hostname) lines.push(info.hostname);
  if (info.processor) lines.push(`${shortProcessor(info.processor.model)} · ${info.processor.threads} threads`);
  const gpu = info.gpus[0];
  if (info.memory > 0) lines.push(gpu ? `${formatMemory(info.memory)} memory · ${gpu}` : `${formatMemory(info.memory)} memory`);
  else if (gpu) lines.push(gpu);
  if (info.disk) lines.push(`${formatStorage(info.disk.total)} storage, ${formatStorage(info.disk.free)} available`);
  if (info.base) lines.push(`Based on ${info.base}`);
  return lines;
}
