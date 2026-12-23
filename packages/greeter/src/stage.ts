/**
 * Which surface is on which screen: the login form on one (`mainScreen`), a backdrop on every other. A screen plugged in
 * or out moves the form, which opens where it was left, since the step and what is typed live outside it (sign-in.ts).
 */

import { mainScreen, type Screen } from "./screens.ts";

/** A surface showing; closing ends its host. */
export interface Shown {
  output: string | undefined;
  close(): void;
}

/** Opens a surface on `output`; undefined: the compositor's choice. */
export type Show = (what: "form" | "backdrop", output: string | undefined) => Shown;

export class Stage {
  private form: Shown | null = null;
  private readonly backdrops = new Map<string, Shown>();
  private isTold = false;

  constructor(private readonly show: Show) {}

  /** The screens as the compositor lists them now. With none, nothing shows: a screen that comes back opens it anew. */
  arrange(screens: readonly Screen[]): void {
    this.isTold = true;
    const main = mainScreen(screens);
    const others = new Set(screens.map((screen) => screen.name).filter((name) => name !== main));
    for (const [name, backdrop] of this.backdrops) {
      if (others.has(name)) continue;
      backdrop.close();
      this.backdrops.delete(name);
    }
    if (this.form && this.form.output !== main) this.closeForm();
    if (main !== undefined) this.form ??= this.show("form", main);
    for (const name of others) {
      if (!this.backdrops.has(name)) this.backdrops.set(name, this.show("backdrop", name));
    }
  }

  /** The compositor has said nothing: the form opens where it puts it. */
  openAnyway(): void {
    if (!this.isTold) this.form ??= this.show("form", undefined);
  }

  close(): void {
    this.closeForm();
    for (const backdrop of this.backdrops.values()) backdrop.close();
    this.backdrops.clear();
  }

  private closeForm(): void {
    this.form?.close();
    this.form = null;
  }
}
