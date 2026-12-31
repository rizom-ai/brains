import type { RuntimeHealthCheck } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";

/**
 * How long pulls fail, from the first to the latest, before the health check
 * warns: a repository that is down for a moment is back within it.
 */
const PULL_WARNING_AFTER_MS = 30 * 60_000;

type FailuresSchema = z.ZodObject<{
  since: z.ZodString;
  latest: z.ZodString;
}>;
const failuresSchema: FailuresSchema = z.object({
  since: z.string().datetime(),
  latest: z.string().datetime(),
});

/**
 * The syncs that failed since one last worked: with the repository, and of
 * the content folder. A kind that is not failing has none.
 */
export const syncFailuresSchema: z.ZodObject<{
  git: z.ZodOptional<FailuresSchema>;
  source: z.ZodOptional<FailuresSchema>;
}> = z.object({
  git: failuresSchema.optional(),
  source: failuresSchema.optional(),
});
export type SyncFailures = z.output<typeof syncFailuresSchema>;
export type FailingSyncKind = keyof SyncFailures;

export function isFailingSyncKind(kind: string): kind is FailingSyncKind {
  return kind === "git" || kind === "source";
}

/** One more sync failed; the first of them keeps its time. */
export function noteFailedSync(
  failures: SyncFailures,
  kind: FailingSyncKind,
  at: string,
): void {
  failures[kind] = { since: failures[kind]?.since ?? at, latest: at };
}

/** What the Sync page says while syncs of this kind fail. */
export function failingSyncText(
  failures: SyncFailures,
  kind: string,
): string | undefined {
  if (!isFailingSyncKind(kind)) return undefined;
  const failing = failures[kind];
  if (!failing) return undefined;
  const sync = kind === "git" ? "with the repository" : "of the content folder";
  return `The last sync ${sync} failed, and none has worked since ${minute(failing.since)}.`;
}

/**
 * A repository that keeps failing warns, and no more: the brain works on its
 * own content meanwhile, and a deploy may be what repairs the connection.
 * The message stays the same while it lasts, so it is logged once.
 */
export function failingPullHealth(
  failures: SyncFailures,
): Omit<RuntimeHealthCheck, "name"> | undefined {
  const failing = failures.git;
  if (!failing) return undefined;
  const lasted = Date.parse(failing.latest) - Date.parse(failing.since);
  if (lasted < PULL_WARNING_AFTER_MS) return undefined;
  return {
    status: "warning",
    message: `Directory Git pulls fail: none has worked since ${minute(failing.since)}`,
    details: { since: failing.since },
  };
}

function minute(iso: string): string {
  return `${iso.slice(0, 16).replace("T", " ")} UTC`;
}
