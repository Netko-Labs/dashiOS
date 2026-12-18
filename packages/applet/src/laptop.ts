/** Immediate laptop actions stay separate from portable plans. */
import { bool, type Infer, int, literal, maybe, nullable, obj } from "@dashi/shape";
import { type Refusal, refuse } from "@dashi/shape/kit";

const panel = literal("graphics", "displays", "keyboard", "battery", "trackpad", "mouse", "about", "bluetooth", "updates");
const choice = literal("automatic", "hybrid", "smart", "integrated");
const select = obj({ type: literal("laptop"), graphics: choice });
const show = obj({ type: literal("laptop"), pane: panel });
const panelRate = obj({ type: literal("laptop"), refresh: literal("automatic", "fast", "battery") });
const hz = int({ min: 1, max: 1_000_000 });
const rates = obj({ automatic: bool(), current: hz, fast: hz, battery: hz });
export type PanelInfo = Infer<typeof rates>;
export const panelInfo = (raw: unknown): PanelInfo | null => maybe(rates, raw);
const card = obj({
  choice,
  current: nullable(literal("hybrid", "smart", "integrated", "manual")),
  switchable: bool(),
  status: literal("awake", "asleep", "unknown", "lost"),
  inUse: bool(),
  display: bool(),
});
export type GraphicsInfo = Infer<typeof card>;
export type LaptopAsk = Infer<typeof select> | Infer<typeof show> | Infer<typeof panelRate>;
export type LaptopPane = Infer<typeof panel>;

export function parseLaptopAsk(raw: unknown): LaptopAsk | Refusal {
  return maybe(show, raw) ?? maybe(select, raw) ?? maybe(panelRate, raw) ?? refuse("Choose a laptop pane, graphics mode or panel rate.");
}
export const graphicsInfo = (raw: unknown): GraphicsInfo | null => maybe(card, raw) ?? null;
