/** Fireworks' OpenCode provider owns authentication. The two choices have
 * distinct IDs so a speed test can never select the automatic router. */
export const FLASH_ULTRAFAST = "accounts/fireworks/routers/deepseek-v4p1-flash-1017-ultrafast";

const PROVIDER = "fireworks-ai";
export const FIREWORKS_MODELS = [
  { value: `${PROVIDER}/auto`, label: "Fireworks Nexus Auto" },
  { value: `${PROVIDER}/${FLASH_ULTRAFAST}`, label: "DeepSeek Flash Ultra-fast" },
];

/** Register just the selected model, even on OpenCode versions whose
 * built-in catalog predates the route. Leave the user's provider options intact. */
export function fireworksConfig(model: string | undefined): Record<string, unknown> {
  const selected = FIREWORKS_MODELS.find((item) => item.value === model);
  if (!selected) return {};
  const id = selected.value.slice(PROVIDER.length + 1);
  return { provider: { [PROVIDER]: { models: { [id]: { name: selected.label } } } } };
}
