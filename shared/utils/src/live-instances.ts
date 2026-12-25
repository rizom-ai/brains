/**
 * Which instances of a brain run. A deploy runs two side by side over the
 * same runtime state, so each keeps a record there and renews it for as long
 * as it runs. One that crashed leaves a record that grows old.
 */

/** How often an instance says it is alive. */
export const INSTANCE_BEAT_MS = 10_000;
/** An instance that has not said so for this long is gone. */
export const INSTANCE_STALE_MS = 60_000;

export interface InstanceRecords<T> {
  list(options: { keyPrefix: string }): Promise<{ key: string; value: T }[]>;
  delete(key: string): Promise<boolean>;
}

/** The other instances that run; the records of those gone are removed. */
export async function otherLiveInstances<T extends { beatAt: number }>(
  records: InstanceRecords<T>,
  options: { ownKey: string; keyPrefix: string; now: number },
): Promise<{ key: string; value: T }[]> {
  const others = (await records.list({ keyPrefix: options.keyPrefix })).filter(
    ({ key }) => key !== options.ownKey,
  );
  const gone = others.filter(
    ({ value }) => options.now - value.beatAt > INSTANCE_STALE_MS,
  );
  await Promise.all(gone.map(({ key }) => records.delete(key)));
  return others.filter((other) => !gone.includes(other));
}
