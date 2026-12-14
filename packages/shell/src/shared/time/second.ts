import { useEffect, useState } from "react";

/**
 * Now, turning each whole second while `active` (a countdown is on screen),
 * and not at all otherwise: a widget or capsule that counts ticks only itself.
 */
export function useSecondTick(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          setNow(Date.now());
          schedule();
        },
        1000 - (Date.now() % 1000) + 5,
      );
    };
    setNow(Date.now());
    schedule();
    return () => clearTimeout(timer);
  }, [active]);
  return now;
}
