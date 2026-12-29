/** Run releases in the adapter's teardown order, reporting failures only at the end. */
export async function runPluginCleanups(
  releases: readonly (() => void | Promise<void>)[],
): Promise<void> {
  const failures: unknown[] = [];
  for (const release of releases) {
    try {
      const pending = release();
      if (pending) await pending;
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) {
    throw new AggregateError(failures, "Multiple plugin cleanups failed");
  }
}
