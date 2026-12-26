import { outsidePeerContent } from "@brains/sdk/internal/service-runtime";

/**
 * Ask a peer for its turn in a seminar without naming it on what is written.
 * A seminar keeps what each peer answered, to be published, so marking it for
 * those answers would keep every seminar off the site and from other brains.
 * Whether a peer's answer may be published this way is the owner's to decide;
 * until then only the answers to this seminar's own question are left out.
 * What the question was asked with, and anything else the job reads, is not.
 */
export function askedForSeminar<T>(run: () => T): T {
  return outsidePeerContent(run);
}
