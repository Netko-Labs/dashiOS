/**
 * The taskbar's hover pictures (design.html AN-5; the taskbar round's README, "Hover and click", and its `thumbs.js`;
 * decisions.md D1033), as a small state and pure layout. Resting `REST_MS` on a key with windows opens its windows'
 * pictures over it; while they are open, the pointer reaching another key opens that key's at once, so it can run
 * along the bar; leaving the key and the pictures for `LEAVE_MS` closes them; resting `PEEK_MS` on a picture peeks at
 * its window (the compositor's `peek`), until the pointer leaves it. A press on a key, a menu or a drag closes them.
 * The key stays lit while the pointer is in its pictures.
 */

import { TASKBAR } from "../../theme.ts";

/** How long the pointer rests on a key before its pictures rise. */
export const REST_MS = 400;
/** How long it rests on a picture before that window is peeked at. */
export const PEEK_MS = 500;
/** How long the pointer may be off the key and its pictures (crossing the gap between them) before they go. */
export const LEAVE_MS = 300;

/** What shows: whose pictures (a key), whether the pointer is in them, and the window peeked at. */
export interface PicturesState {
  open: string | null;
  inside: boolean;
  peek: number | null;
}

const CLOSED: PicturesState = { open: null, inside: false, peek: null };

type Timer = ReturnType<typeof setTimeout>;

export class HoverPictures {
  private state: PicturesState = CLOSED;
  private readonly listeners = new Set<() => void>();
  private rest: Timer | null = null;
  private leave: Timer | null = null;
  private peeking: Timer | null = null;
  /** The key under the pointer, if any. */
  private over: string | null = null;

  constructor(private readonly hasWindows: (key: string) => boolean) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): PicturesState => this.state;

  /** The pointer came onto a key: its pictures at once while others show, else after `REST_MS`. */
  keyEnter(key: string): void {
    this.over = key;
    this.stop("leave");
    this.stop("rest");
    if (!this.hasWindows(key)) return this.leaving();
    if (this.state.open !== null) return this.set({ open: key, inside: false, peek: null });
    this.rest = setTimeout(() => {
      this.rest = null;
      if (this.over === key && this.hasWindows(key)) this.set({ open: key, inside: false, peek: null });
    }, REST_MS);
  }

  /** The pointer left a key. */
  keyLeave(key: string): void {
    if (this.over === key) this.over = null;
    this.stop("rest");
    this.leaving();
  }

  /** The pointer came into the pictures, or left them. */
  inside(isInside: boolean): void {
    if (this.state.open === null) return;
    if (isInside) this.stop("leave");
    this.set({ ...this.state, inside: isInside, ...(isInside ? {} : { peek: null }) });
    if (!isInside) this.leaving();
  }

  /** The pointer rests on a picture (`window`), or left it (null): a peek after `PEEK_MS`, and none once it leaves. */
  pointAt(window: number | null): void {
    this.stop("peeking");
    if (window === null) return this.set({ ...this.state, peek: null });
    this.peeking = setTimeout(() => {
      this.peeking = null;
      if (this.state.open !== null && this.state.inside) this.set({ ...this.state, peek: window });
    }, PEEK_MS);
  }

  /** A press, a menu, a drag, the bar going: nothing shows. */
  dismiss(): void {
    this.stop("rest");
    this.stop("leave");
    this.stop("peeking");
    this.set(CLOSED);
  }

  close(): void {
    this.dismiss();
    this.listeners.clear();
  }

  /** Off the key and the pictures: they go after `LEAVE_MS`, unless the pointer comes back. */
  private leaving(): void {
    if (this.state.open === null || this.leave !== null) return;
    this.leave = setTimeout(() => {
      this.leave = null;
      if (!this.state.inside && this.over !== this.state.open) this.dismiss();
    }, LEAVE_MS);
  }

  private stop(which: "rest" | "leave" | "peeking"): void {
    const timer = this[which];
    if (timer !== null) clearTimeout(timer);
    this[which] = null;
  }

  private set(next: PicturesState): void {
    if (next.open === this.state.open && next.inside === this.state.inside && next.peek === this.state.peek) return;
    this.state = next;
    for (const listener of this.listeners) listener();
  }
}

/** Where the pictures go: the panel's left and width (surface points), and each card's width. */
export interface PicturesLaid {
  x: number;
  width: number;
  card: number;
}

const P = TASKBAR.pictures;

/**
 * `count` pictures over a key centred at `center` on a bar `room` wide: cards `P.card` wide, narrower (to `P.least`)
 * when that many would not fit, and at most as many as fit; the panel centred on the key, kept `P.edge` in from the
 * bar's ends.
 */
export function picturesLaid(count: number, center: number, room: number): PicturesLaid & { count: number } {
  const usable = Math.max(0, room - 2 * P.edge);
  const fits = (card: number): number => Math.max(1, Math.floor((usable - 2 * P.pad + P.gap) / (card + P.gap)));
  const shown = Math.max(1, Math.min(count, P.most, fits(P.least)));
  const card = Math.max(P.least, Math.min(P.card, Math.floor((usable - 2 * P.pad - (shown - 1) * P.gap) / shown)));
  const width = shown * card + (shown - 1) * P.gap + 2 * P.pad;
  const x = Math.min(Math.max(P.edge, Math.round(center - width / 2)), Math.max(P.edge, room - P.edge - width));
  return { x, width, card, count: shown };
}

/** How tall the panel is: its padding, a card's head, the gap under it, the picture and the card's foot. */
export const PICTURES_HEIGHT = 2 * P.pad + P.head + P.headGap + P.picture + P.cardPad;
/** The room the taskbar's surface keeps over the bar for the pictures (and the gap under them). */
export const PICTURES_HEADROOM = PICTURES_HEIGHT + P.above;
