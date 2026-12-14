export interface ScanBuffer<T> {
  add(items: T[]): void;
  flush(): Promise<void>;
}

/** Persist scan progress periodically, then drain every pending item on completion. */
export function createScanBuffer<T>(
  key: (item: T) => string,
  persist: (items: T[]) => Promise<void>,
  onError: (error: unknown) => void,
  intervalMs = 2_000,
  combine: (previous: T, incoming: T) => T = (_previous, incoming) => incoming
): ScanBuffer<T> {
  const pending = new Map<string, T>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight: Promise<void> | null = null;
  let draining: Promise<void> | null = null;

  const schedule = (): void => {
    if (pending.size && !timer && !inFlight && !draining) {
      timer = setTimeout(() => {
        timer = null;
        if (!inFlight && pending.size) startWrite();
      }, intervalMs);
    }
  };

  const startWrite = (): Promise<void> => {
    const items = [...pending.values()];
    pending.clear();
    const write = Promise.resolve().then(() => persist(items)).catch(error => {
      onError(error);
      throw error;
    });
    const tracked = write.finally(() => {
      if (inFlight === tracked) inFlight = null;
      schedule();
    });
    inFlight = tracked;
    void tracked.catch(() => {});
    return tracked;
  };

  const flush = (): Promise<void> => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (draining) return draining;
    const run = async () => {
      let lastError: unknown = null;
      while (inFlight || pending.size) {
        if (!inFlight) startWrite();
        try { await inFlight; } catch (error) { lastError = error; }
      }
      if (lastError) throw lastError;
    };
    const tracked = run().finally(() => {
      if (draining === tracked) draining = null;
      schedule();
    });
    draining = tracked;
    return tracked;
  };

  const add = (items: T[]): void => {
    for (const item of items) {
      const id = key(item);
      const previous = pending.get(id);
      pending.set(id, previous === undefined ? item : combine(previous, item));
    }
    schedule();
  };

  return { add, flush };
}
