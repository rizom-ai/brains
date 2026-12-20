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
  beat: () => Promise<boolean>;
  onStale: () => void;
  onError: (error: unknown) => void;
}): () => Promise<void> {
  let inFlight: Promise<void> | null = null;
  let stopped = false;
  const timer = setInterval(
    () => {
      if (stopped || inFlight) return;
      inFlight = options
        .beat()
        .then((current) => {
          if (!current) options.onStale();
        })
        .catch(options.onError)
        .finally(() => {
          inFlight = null;
        });
    },
    Math.max(1, options.intervalMs),
  );

  return async (): Promise<void> => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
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
