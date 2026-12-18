/**
 * Photos on a TV (docs/tv/design.md, "Apps"; decisions.md D1720): the albums, an album's pictures, and one picture on
 * the whole screen, worked with the remote's directions, Center and Back. It keeps where the ring is on each page, the
 * file each picture is drawn from (shown.ts) with the next one made ready ahead, and the slideshow: a picture every
 * `SLIDE_MS` round the album, the screen kept on while it plays.
 */

import { gridMove, TV_PICTURES, type TvKey } from "@dashi/ui/tv";
import type { FileItem } from "../../../src/shared/files/index.ts";
import type { Album } from "./albums.ts";
import { FootLine } from "./foot-line.ts";
import type { PhotosNeeds, PhotosStart, PhotosView } from "./types.ts";

/** A slideshow's picture stays this long. */
export const SLIDE_MS = 6000;

export class TvPhotos {
  private scene: PhotosView["scene"] = "albums";
  private albums: readonly Album[] = [];
  private album: Pick<Album, "path" | "name"> | null = null;
  private items: readonly FileItem[] = [];
  /** The ring on the albums, and on the open album (the picture that shows, in a picture). */
  private atAlbum = 0;
  private at = 0;
  private reading = true;
  /** The files pictures are drawn from, by path: null for one that can't be, absent until it is known. */
  private readonly ready = new Map<string, string | null>();
  /** What shows until the picture stepped to is ready. */
  private held: string | null = null;
  private playing = false;
  private readonly line = new FootLine(() => this.changed());
  private slide: ReturnType<typeof setTimeout> | null = null;
  /** The pictures a slideshow passed over in a row. */
  private passed = 0;
  private reads = 0;
  private shown: PhotosView;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly needs: PhotosNeeds,
    private readonly alone: PhotosStart | null = null,
  ) {
    if (alone) {
      this.scene = "picture";
      this.album = { path: alone.folder, name: alone.name };
      void this.readPictures(alone.folder, alone.path);
    } else void this.readAlbums();
    this.shown = this.view();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = (): PhotosView => this.shown;

  close(): void {
    this.stop();
    this.line.hide();
  }

  key(key: TvKey): void {
    if (this.scene === "picture") this.pictureKey(key);
    else if (key.kind === "move") this.move(gridMove(this.ring(), key.direction, this.count(), TV_PICTURES.columns));
    // A button kept down says it once: Back held would otherwise leave every page, and the app.
    else if (key.kind === "choose" && !key.held) this.choose(this.ring());
    else if (key.kind === "back" && !key.held) this.back();
    this.changed();
  }

  /** The tile at `index` chosen: an album is gone into, a picture fills the screen. */
  choose(index: number): void {
    if (this.scene === "albums") {
      const album = this.albums[index];
      if (!album) return;
      this.atAlbum = index;
      this.album = album;
      this.scene = "album";
      this.items = [];
      this.at = 0;
      void this.readPictures(album.path);
    } else if (this.scene === "album" && this.items[index]) {
      this.scene = "picture";
      this.held = null;
      this.show(index);
    }
    this.changed();
  }

  private pictureKey(key: TvKey): void {
    if (key.kind === "back") {
      if (!key.held) this.back();
      return;
    }
    if (key.kind === "choose") {
      if (!key.held) this.playing ? this.stop() : this.play();
    } else if (key.kind === "move" && (key.direction === "left" || key.direction === "right")) {
      // By hand it stops at the ends, where the line says so; a slideshow starts its wait again.
      const to = Math.max(0, Math.min(this.at + (key.direction === "left" ? -1 : 1), this.items.length - 1));
      if (to !== this.at) this.show(to);
      this.rearm();
    }
    this.line.show();
  }

  /** Up a page: a picture to its album (or out, opened by itself), an album to the albums, the albums out of Photos. */
  private back(): void {
    if (this.scene === "picture") {
      this.stop();
      this.line.hide();
      if (this.alone) return this.needs.leave();
      this.scene = "album";
    } else if (this.scene === "album") {
      this.scene = "albums";
      this.album = null;
      this.items = [];
      void this.readAlbums();
    } else this.needs.leave();
  }

  /** The window left the screen, or is seen again: a slideshow nobody sees stops, and the albums are read again. */
  seen(visible: boolean): void {
    if (!visible) this.stop();
    else if (this.scene === "albums") void this.readAlbums();
    this.changed();
  }

  private ring(): number {
    return this.scene === "albums" ? this.atAlbum : this.at;
  }

  private count(): number {
    return this.scene === "albums" ? this.albums.length : this.items.length;
  }

  private move(to: number): void {
    if (this.scene === "albums") this.atAlbum = to;
    else this.at = to;
  }

  private async readAlbums(): Promise<void> {
    const read = ++this.reads;
    const was = this.albums[this.atAlbum]?.path;
    const albums = await this.needs.albums().catch((): Album[] => []);
    if (read !== this.reads) return;
    this.albums = albums;
    this.reading = false;
    const kept = albums.findIndex((album) => album.path === was);
    this.atAlbum = kept >= 0 ? kept : Math.max(0, Math.min(this.atAlbum, albums.length - 1));
    this.changed();
  }

  /** `open`: the picture to show at once (one opened by itself). */
  private async readPictures(folder: string, open?: string): Promise<void> {
    const read = ++this.reads;
    this.reading = true;
    const items = await this.needs.pictures(folder).catch((): FileItem[] => []);
    if (read !== this.reads) return;
    this.items = items;
    this.reading = false;
    const opened = items.findIndex((item) => item.path === open);
    if (open !== undefined) this.show(Math.max(0, opened));
    this.changed();
  }

  /** The picture at `index` on the screen, its line with it; its file is made ready, and the next one's after it. */
  private show(index: number): void {
    this.at = index;
    this.line.show();
    this.prepare(index);
  }

  private prepare(index: number): void {
    const item = this.items[index];
    if (!item || this.ready.has(item.path)) return this.settled();
    void this.needs.shown(item).then((file) => {
      this.ready.set(item.path, file);
      this.settled();
      this.changed();
    });
  }

  /** The picture that shows has its file (or can't have one): the one after it is made ready, and a slideshow waits on. */
  private settled(): void {
    const item = this.items[this.at];
    if (!item || !this.ready.has(item.path)) return;
    const file = this.ready.get(item.path) ?? null;
    const next = this.items[this.following()];
    if (next && !this.ready.has(next.path))
      void this.needs
        .shown(next)
        .then((made) => this.ready.set(next.path, made))
        .then(() => this.changed());
    // A slideshow passes over what can't be shown, unless nothing in the album can be.
    if (this.playing && this.slide === null && file === null && this.passed < this.items.length) {
      this.passed++;
      return this.advance();
    }
    this.held = file;
    if (file !== null) this.passed = 0;
    if (this.playing && this.slide === null) this.slide = setTimeout(() => this.advance(), SLIDE_MS);
  }

  /** The picture after the one that shows: round to the first while a slideshow plays. */
  private following(): number {
    const next = this.at + 1;
    return next < this.items.length ? next : this.playing ? 0 : this.at;
  }

  private advance(): void {
    this.slide = null;
    if (!this.playing || this.scene !== "picture") return;
    this.at = this.following();
    this.prepare(this.at);
    this.changed();
  }

  private play(): void {
    this.playing = true;
    this.needs.awake(true);
    this.settled();
  }

  private stop(): void {
    if (this.slide) clearTimeout(this.slide);
    this.slide = null;
    if (!this.playing) return;
    this.playing = false;
    this.needs.awake(false);
  }

  /** A step by hand while it plays: the picture stepped to gets its whole time. */
  private rearm(): void {
    if (!this.slide) return;
    clearTimeout(this.slide);
    this.slide = null;
    this.settled();
  }

  private changed(): void {
    this.shown = this.view();
    for (const listener of this.listeners) listener();
  }

  private view(): PhotosView {
    const item = this.scene === "picture" ? this.items[this.at] : undefined;
    const file = item ? this.ready.get(item.path) : undefined;
    const next = item ? this.items[this.following()] : undefined;
    return {
      scene: this.scene,
      albums: this.albums,
      album: this.album,
      items: this.items,
      at: Math.max(0, Math.min(this.ring(), this.count() - 1)),
      reading: this.reading,
      // Until the picture stepped to is ready the one before it stays.
      source: file === undefined ? this.held : file,
      ahead: (next && next !== item ? this.ready.get(next.path) : null) ?? null,
      cannot: file === null,
      lineShown: this.line.shown,
      playing: this.playing,
    };
  }
}
