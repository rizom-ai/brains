import { z } from "./zod";

/** Two views of a page within this long are one visit. */
const VISIT_MS = 30 * 60 * 1000;

/**
 * A person's visits to a page: when they were last there, and the visit
 * before that, which is the line between what they have seen and what is
 * new to them while they look around.
 */
export const pageVisitSchema: z.ZodObject<{
  since: z.ZodISODateTime;
  visitedAt: z.ZodISODateTime;
}> = z.object({
  since: z.iso.datetime(),
  visitedAt: z.iso.datetime(),
});

export type PageVisit = z.output<typeof pageVisitSchema>;

/**
 * The visit a page view makes of the one before it. A first visit finds
 * nothing new. Coming back later, what happened since the last visit is
 * new; a view soon after another is the same visit, so what was new stays
 * marked while the reader looks around.
 */
export function pageVisit(previous: PageVisit | null, now: Date): PageVisit {
  const visitedAt = now.toISOString();
  if (!previous) return { since: visitedAt, visitedAt };
  return now.getTime() - Date.parse(previous.visitedAt) > VISIT_MS
    ? { since: previous.visitedAt, visitedAt }
    : { since: previous.since, visitedAt };
}
