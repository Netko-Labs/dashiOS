import type { NativeHostOptions } from "@mirinjs/metal";
import type { ReactElement } from "react";
import type { SheetActions, SheetStore } from "./model.ts";

/** A sheet and the surface it is on. */
export interface SheetOnSurface {
  options: NativeHostOptions;
  element: ReactElement;
}
/** Draws what asks for the password or the PIN. A TV has its own (television/lib/prompts.tsx). */
export type DrawSheet = (store: SheetStore, actions: SheetActions) => SheetOnSurface;
