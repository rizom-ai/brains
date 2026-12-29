/** What an operation raced against a timer settled with. */
export type OperationOutcome<T> =
  { kind: "success"; value: T } | { kind: "failure"; error: unknown };

/**
 * Start a guarded heartbeat interval: at most one beat in flight, a false
 * beat reports staleness, and the returned stop function awaits the last
 * in-flight beat.
 */
export function startHeartbeatLoop(options: {
  intervalMs: number;
  signal?: AbortSignal | undefined;
  beat: () => Promise<boolean>;
  onStale: () => void;
  onError: (error: unknown) => void;
}): () => Promise<void> {
  let inFlight: Promise<void> | null = null;
  let stopped = false;
  const { signal } = options;
  if (signal?.aborted) return async () => undefined;
  const timer = setInterval(
    () => {
      if (stopped || inFlight) return;
      inFlight = options
        .beat()
        .then((current) => {
          if (!current && !signal?.aborted) options.onStale();
        })
        .catch((error: unknown) => {
          if (!signal?.aborted) options.onError(error);
        })
        .finally(() => {
          inFlight = null;
        });
    },
    Math.max(1, options.intervalMs),
  );

  const clear = (): void => {
    stopped = true;
    clearInterval(timer);
  };
  signal?.addEventListener("abort", clear, { once: true });
  return async (): Promise<void> => {
    signal?.removeEventListener("abort", clear);
    clear();
    await inFlight;
  };
}

export async function raceOutcome<T>(
  outcome: Promise<OperationOutcome<T>>,
  timeoutMs: number,
): Promise<OperationOutcome<T> | { kind: "timeout" }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<{ kind: "timeout" }>((resolve) => {
    timer = setTimeout(
      () => resolve({ kind: "timeout" }),
      Math.max(1, timeoutMs),
    );
  });
  try {
    return await Promise.race([outcome, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
