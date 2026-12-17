import { useEffect, useState } from "react";

/** Display the service's deadline. The UI never opens or closes a mic on a timer. */
export function useRemaining(until: number | null, now: () => number): number {
  const [, tick] = useState(0);
  useEffect(() => {
    if (until === null) return;
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [until]);
  return until === null ? 0 : Math.max(0, Math.ceil((until - now()) / 1000));
}
