import { useCallback, useEffect, useRef, useState } from "react";

/** Runs `onIdle` when nobody has pressed a key for `ms` while `waiting`; gives what says one was pressed. */
export function useIdle(waiting: boolean, ms: number, onIdle: () => void): () => void {
  const [pressed, setPressed] = useState(0);
  const idle = useRef(onIdle);
  idle.current = onIdle;
  // biome-ignore lint/correctness/useExhaustiveDependencies: every key starts the wait again
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => idle.current(), ms);
    return () => clearTimeout(timer);
  }, [waiting, ms, pressed]);
  return useCallback(() => setPressed((count) => count + 1), []);
}
