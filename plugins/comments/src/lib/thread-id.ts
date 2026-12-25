/** The UTC second a thread was opened, as an id segment: no colon in it. */
export function threadStamp(at: Date): string {
  return `${at.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
}

/**
 * A thread's id: its entry's type and id, then its stamp. The id's segments
 * are the folders its file lives in, so every thread on one entry sits in
 * one folder.
 */
export function threadId(
  entityType: string,
  entityId: string,
  stamp: string,
): string {
  return `${entityType}:${entityId}:${stamp}`;
}
