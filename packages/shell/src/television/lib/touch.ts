/**
 * What the remote's touch surface is for, asked of dashi-remote over its socket (docs/tv/design.md, "The remote"):
 * `steps`, a swipe is an arrow key and Center is Enter, for the TV's own screens; `pointer`, a trackpad and its click,
 * for an app. It holds while this connection does; with nobody asking it is `steps`.
 */

export const TOUCH_SOCKET = "/run/dashi-remote/touch.sock";
/** The wait before asking again: the service may start later, or restart. */
const RETRY_MS = 5_000;

export type TouchUse = "pointer" | "steps";

export class RemoteTouch {
  private use: TouchUse = "steps";
  private say: ((line: string) => void) | null = null;
  private hangUp = (): void => {};
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(private readonly path: string = TOUCH_SOCKET) {
    this.connect();
  }

  ask(use: TouchUse): void {
    if (use === this.use) return;
    this.use = use;
    this.say?.(`${use}\n`);
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.hangUp();
  }

  private connect(): void {
    this.timer = null;
    const again = (): void => {
      this.say = null;
      if (!this.closed && this.timer === null) this.timer = setTimeout(() => this.connect(), RETRY_MS);
    };
    Bun.connect({
      unix: this.path,
      socket: {
        open: (socket) => {
          if (this.closed) return void socket.end();
          this.hangUp = () => socket.end();
          this.say = (line) => void socket.write(line);
          socket.write(`${this.use}\n`);
        },
        data: () => {},
        close: again,
        error: () => {},
      },
    }).catch(again);
  }
}
