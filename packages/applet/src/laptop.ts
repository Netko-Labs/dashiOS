/** Immediate laptop actions stay separate from portable plans. */
import { bool, type Infer, literal, maybe, nullable, obj } from "@dashi/shape";
import { type Refusal, refuse } from "@dashi/shape/kit";

const panel = literal("graphics", "displays", "keyboard", "battery", "trackpad", "mouse", "about", "bluetooth");
const choice = literal("automatic", "hybrid", "smart", "integrated");
const select = obj({ type: literal("laptop"), graphics: choice });
const show = obj({ type: literal("laptop"), pane: panel });
const card = obj({
  choice,
  current: nullable(literal("hybrid", "smart", "integrated", "manual")),
  switchable: bool(),
  status: literal("awake", "asleep", "unknown", "lost"),
  inUse: bool(),
  display: bool(),
});
export type GraphicsInfo = Infer<typeof card>;
export type LaptopAsk = Infer<typeof select> | Infer<typeof show>;
export type LaptopPane = Infer<typeof panel>;

export function parseLaptopAsk(raw: unknown): LaptopAsk | Refusal {
  return maybe(show, raw) ?? maybe(select, raw) ?? refuse("Choose a laptop pane or a graphics mode.");
}
export const graphicsInfo = (raw: unknown): GraphicsInfo | null => maybe(card, raw) ?? null;
