import { useCallback, useEffect, useRef, useState } from 'react';

interface PollingOptions {
  intervalMs?: number;
  /** When false, no timer runs (initial load still happens). */
  enabled?: boolean;
}

/**
 * Polls `fn` on an interval: sequential (never overlapping), paused while the tab is hidden.
 * `refresh()` runs immediately; if a poll is in flight it queues one more run after it.
 */
export function usePolling<T>(fn: () => Promise<T>, { intervalMs = 3000, enabled = true }: PollingOptions = {}) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<unknown>();
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const inFlight = useRef<Promise<void> | null>(null);
  const rerun = useRef(false);
  const alive = useRef(true);

  const run = useCallback(async (): Promise<void> => {
    try {
      const next = await fnRef.current();
      if (!alive.current) return;
      setData(next);
      setError(undefined);
    } catch (e) {
      if (alive.current) setError(e);
    } finally {
      if (alive.current) setLoading(false);
    }
  }, []);

  const refresh = useCallback((): Promise<void> => {
    if (inFlight.current) {
      rerun.current = true;
      return inFlight.current;
    }
    const p = (async () => {
      do {
        rerun.current = false;
        await run();
      } while (rerun.current && alive.current);
    })().finally(() => {
      inFlight.current = null;
    });
    inFlight.current = p;
    return p;
  }, [run]);

  useEffect(() => {
    alive.current = true;
    void refresh();
    return () => {
      alive.current = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (stopped) return;
      if (document.visibilityState === 'visible') await refresh();
      if (!stopped) timer = setTimeout(tick, intervalMs);
    };
    timer = setTimeout(tick, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, intervalMs, refresh]);

  return { data, error, loading, refresh, setData };
}
