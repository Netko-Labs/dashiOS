export type Direction = "up" | "down" | "left" | "right";

/** What a key does to the field. */
export type Edit = { kind: "type"; text: string } | { kind: "erase" } | { kind: "clear" } | { kind: "submit" };

/** A key press as the TV's screens read it. `held`: it repeats because it is kept down. */
export type TvKey =
  | { kind: "move"; direction: Direction }
  | { kind: "choose"; held: boolean }
  | { kind: "back"; held: boolean }
  | { kind: "backspace" }
  | { kind: "text"; text: string }
  /** One that means nothing here; it still wakes the screen. */
  | { kind: "other" };
