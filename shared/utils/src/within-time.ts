/**
 * What a call comes to, or nothing if it fails or its time is up. For a
 * best-effort answer a caller can do without: a late call keeps running, but
 * nobody waits for it, and its failure is never surfaced. Handle a failure
 * inside `call` when it must be seen.
 */
export async function withinTime<T>(
  timeoutMs: number,
  call: () => Promise<T | undefined>,
): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), timeoutMs);
  });
  try {
    return await Promise.race([call(), timedOut]);
  } catch {
    // Both a synchronous throw and a rejected best-effort call mean no answer.
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}
