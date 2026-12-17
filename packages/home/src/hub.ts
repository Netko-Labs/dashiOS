/**
 * The household's hub: Home Assistant over its WebSocket (https://developers.home-assistant.io/docs/api/websocket).
 * Signs in with the owner's token, reads every state once, hears each change, and asks for an action. Only the
 * entities the owner listed are kept. A link that goes is made again, later each time; a token the hub refuses is not
 * tried again (the hub would lock this address out).
 */

import { type Infer, lenientList, literal, nullable, obj, optional, str, union } from "@dashi/shape";
import { type Config, socketUrl } from "./config.ts";
import { parseLine } from "./protocol.ts";
import { actionFor, ENTITY_STATE, type EntityState } from "./tiles.ts";

const loose = { strict: false } as const;
const MESSAGE = union(
  obj({ type: literal("auth_required") }, loose),
  obj({ type: literal("auth_ok") }, loose),
  obj({ type: literal("auth_invalid") }, loose),
  obj({ type: literal("result"), result: optional(lenientList(ENTITY_STATE)) }, loose),
  obj({ type: literal("event"), event: obj({ data: obj({ entity_id: str(), new_state: nullable(ENTITY_STATE) }, loose) }, loose) }, loose),
);
type Message = Infer<typeof MESSAGE>;

/** The part of a WebSocket the hub uses, so a test can stand in for one. */
export interface Link {
  send(text: string): void;
  close(): void;
}
export interface LinkEvents {
  onMessage(text: string): void;
  onClose(): void;
}
export type OpenLink = (url: string, events: LinkEvents) => Link;

export const openWebSocket: OpenLink = (url, events) => {
  const socket = new WebSocket(url);
  socket.onmessage = ({ data }) => {
    if (typeof data === "string") events.onMessage(data);
  };
  // An error is always followed by a close.
  socket.onclose = () => events.onClose();
  return { send: (text) => socket.send(text), close: () => socket.close() };
};

/** The wait before the link is made again: doubled each time, up to a minute. */
const RETRY_MS = { first: 2_000, most: 60_000 } as const;

export interface HubEvents {
  onChange(online: boolean, states: ReadonlyMap<string, EntityState>): void;
  log(words: string): void;
}

export class Hub {
  private readonly states = new Map<string, EntityState>();
  private readonly wanted: ReadonlySet<string>;
  private link: Link | null = null;
  private online = false;
  private next = 1;
  private wait: number = RETRY_MS.first;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly config: Config,
    private readonly events: HubEvents,
    private readonly open: OpenLink = openWebSocket,
  ) {
    this.wanted = new Set(config.show.map(({ entity }) => entity));
  }

  start(): void {
    this.timer = null;
    this.next = 1;
    const link = this.open(socketUrl(this.config.url), {
      onMessage: (text) => {
        if (this.link === link) this.heard(text);
      },
      onClose: () => {
        if (this.link === link) this.lost();
      },
    });
    this.link = link;
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    const link = this.link;
    this.link = null;
    link?.close();
  }

  /** Work an entity; its new state comes as any other change does. */
  act(entity: string): void {
    if (!this.online) return;
    const { domain, service } = actionFor(entity);
    this.ask({ type: "call_service", domain, service, target: { entity_id: entity } });
  }

  private ask(request: Record<string, unknown>): void {
    this.link?.send(JSON.stringify({ id: this.next++, ...request }));
  }

  private heard(text: string): void {
    const parsed = MESSAGE.parse(parseLine(text));
    // Replies to what was asked, and events of kinds not asked for, hold nothing to read.
    if (parsed.ok) this.take(parsed.value);
  }

  private take(message: Message): void {
    switch (message.type) {
      case "auth_required":
        return this.link?.send(JSON.stringify({ type: "auth", access_token: this.config.token }));
      case "auth_invalid":
        this.events.log("the hub refuses the token; put a new one in /etc/dashi/home.json and restart dashi-home");
        return this.stop();
      case "auth_ok":
        this.wait = RETRY_MS.first;
        // Changes first: one that comes while the states are read is not lost.
        this.ask({ type: "subscribe_events", event_type: "state_changed" });
        return this.ask({ type: "get_states" });
      case "result":
        if (!message.result) return;
        this.states.clear();
        for (const state of message.result) if (this.wanted.has(state.entity_id)) this.states.set(state.entity_id, state);
        if (!this.online) this.events.log(`the hub answers; ${this.states.size} of ${this.wanted.size} listed things are there`);
        this.online = true;
        return this.events.onChange(true, this.states);
      case "event": {
        const { entity_id, new_state } = message.event.data;
        if (!this.wanted.has(entity_id)) return;
        if (new_state) this.states.set(entity_id, new_state);
        else this.states.delete(entity_id);
        return this.events.onChange(this.online, this.states);
      }
    }
  }

  private lost(): void {
    this.link = null;
    if (this.online) {
      this.online = false;
      this.events.log("the hub stopped answering");
      this.events.onChange(false, this.states);
    }
    this.timer = setTimeout(() => this.start(), this.wait);
    this.wait = Math.min(RETRY_MS.most, this.wait * 2);
  }
}
