import { outsidePeerContent } from "@brains/sdk/internal/service-runtime";

/**
 * The one job whose writes do not name the brains it read. A seminar keeps
 * what each peer answered, to be published, so marking it would keep every
 * seminar off the site and from other brains. Whether a peer's answer may be
 * published this way is the owner's to decide; until then seminars are held
 * and redone as they were before entries were marked.
 */
export function leaveSeminarUnmarked<T>(run: () => T): T {
  return outsidePeerContent(run);
}
