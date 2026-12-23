import type { Compositor } from "../compositor/index.ts";
import { METAL_HOST } from "../shared/apps/index.ts";
import { hostIsResident, ResidentHost, type ResidentOptions } from "./host.tsx";

export type LayerCompositor = Pick<Compositor, "session" | "layerVisibility">;

/** Only keep a separate host for this surface when we can also keep its renderer. */
export function residentLayer(compositor: LayerCompositor, namespace: string, options: Omit<ResidentOptions, "visibility"> = {}): ResidentHost {
  const supports = options.supports ?? hostIsResident;
  return new ResidentHost(METAL_HOST, {
    ...options,
    supports: async (binary) => (await compositor.session()).hiddenLayers === true && supports(binary),
    visibility: (visible) => compositor.layerVisibility({ namespace, visible }),
  });
}
