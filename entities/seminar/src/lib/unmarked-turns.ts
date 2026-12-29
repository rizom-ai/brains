import { outsidePeerContent } from "@brains/sdk/internal/service-runtime";

/**
 * Ask a peer for its turn in a seminar without naming it on what is written.
 * A seminar keeps what each peer answered, to be published, so marking it for
 * those answers would keep every seminar off the site and from other brains.
 * A brain that answers a seminar answers for publication, and each message it
 * is sent says so (`closingLines`). Only the answers to this seminar's own
 * messages are left out: what the question was asked with, and anything else
 * the job reads, still marks the seminar.
 */
export function askedForSeminar<T>(run: () => T): T {
  return outsidePeerContent(run);
}
