import { useEffect, useState } from "react";
import { POWER_CONFIRM_MS } from "../../sign-in/index.ts";

/** What waits for a second press (Restart and Shut Down), forgotten after a moment. */
export function useArmed<Item extends string>(): [Item | null, (item: Item | null) => void] {
  const [armed, setArmed] = useState<Item | null>(null);
  useEffect(() => {
    if (armed === null) return;
    const timer = setTimeout(() => setArmed(null), POWER_CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [armed]);
  return [armed, setArmed];
}
