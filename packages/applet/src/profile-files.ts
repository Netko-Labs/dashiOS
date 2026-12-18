/**
 * One JSON document chosen in Dashi's file dialog, in either direction.
 * An applet can suggest a leaf name. Paths never cross this channel.
 */
import { isRecord } from "@dashi/shape";
import { isRefusal, type Refusal, record, refuse } from "@dashi/shape/kit";

export const PROFILE_PROTOCOL = 8;
// Allow room in a 64 KiB line for the envelope and JSON string escaping.
export const PROFILE_BYTES = 30 * 1024;
export type ProfileRequest = { type: "profile-file"; action: "open" } | { type: "profile-file"; action: "save"; name: string; text: string };
export type ProfileReply =
  | { type: "profile-file"; result: "cancelled" | "saved" }
  | { type: "profile-file"; result: "opened"; text: string }
  | { type: "profile-file"; result: "failed"; message: string };

export function profileJson(text: unknown): string | null {
  if (typeof text !== "string") return null;
  try {
    const value: unknown = JSON.parse(text, (_key, field: unknown) => {
      if (typeof field === "number" && !Number.isFinite(field)) throw new Error("Not a finite number");
      return field;
    });
    if (!isRecord(value) || Array.isArray(value)) return null;
    const compact = JSON.stringify(value);
    return Buffer.byteLength(compact) <= PROFILE_BYTES ? compact : null;
  } catch {
    return null;
  }
}

export function parseProfileRequest(raw: Record<string, unknown>): ProfileRequest | Refusal {
  const fields = record(raw, "profile-file", raw.action === "open" ? ["type", "action"] : ["type", "action", "name", "text"]);
  if (isRefusal(fields)) return fields;
  if (fields.action === "open") return { type: "profile-file", action: "open" };
  if (fields.action !== "save" || typeof fields.name !== "string" || !/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,47}\.json$/u.test(fields.name))
    return refuse("Choose a short filename ending in .json.");
  const text = profileJson(fields.text);
  if (text === null) return refuse("Choose a JSON object up to 30 KiB.");
  return { type: "profile-file", action: "save", name: fields.name, text };
}

export function parseProfileReply(fields: Record<string, unknown>): ProfileReply | null {
  const result = fields.result;
  if (result === "cancelled" || result === "saved") return { type: "profile-file", result };
  if (result === "failed" && typeof fields.message === "string") return { type: "profile-file", result, message: fields.message };
  const text = result === "opened" ? profileJson(fields.text) : null;
  return text === null ? null : { type: "profile-file", result: "opened", text };
}

/** Only one dialog at a time. Never replay a file operation after a reconnect. */
export class ProfileFiles {
  private pending: ((reply: ProfileReply) => void) | null = null;
  constructor(
    private readonly ready: () => boolean,
    private readonly write: (line: string) => void,
  ) {}

  get available(): boolean {
    return this.ready();
  }

  async open(): Promise<string | null> {
    const reply = await this.ask({ type: "profile-file", action: "open" });
    return reply.result === "opened" ? reply.text : null;
  }

  async save(name: string, text: string): Promise<boolean> {
    const reply = await this.ask({ type: "profile-file", action: "save", name, text });
    return reply.result === "saved";
  }

  receive(reply: ProfileReply): void {
    const finish = this.pending;
    this.pending = null;
    finish?.(reply);
  }

  disconnected(): void {
    this.receive({ type: "profile-file", result: "failed", message: "Dashi disconnected. Check the file before trying again." });
  }

  private async ask(request: ProfileRequest): Promise<ProfileReply> {
    if (!this.available) throw new Error("This Dashi does not offer profile files.");
    if (this.pending) throw new Error("Finish the open file dialog first.");
    const checked = parseProfileRequest(request);
    if (isRefusal(checked)) throw new Error(checked.error);
    const reply = await new Promise<ProfileReply>((resolve) => {
      this.pending = resolve;
      this.write(`${JSON.stringify(checked)}\n`);
    });
    if (reply.result === "failed") throw new Error(reply.message);
    return reply;
  }
}
