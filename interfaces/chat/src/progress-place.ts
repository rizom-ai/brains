import type { JobProgressEvent } from "@brains/sdk/internal/interface-runtime";
import { stillFits, type Place, type PlacedThread } from "./place-level";

/** Jobs whose place is remembered; the oldest gives way. */
const JOBS_KEPT = 1_000;

/**
 * Whether a job's progress may still be posted where it was started. What it
 * says was written for whoever could read along then, so once the place is
 * open to more people it is kept back for good.
 */
export class ProgressPlaces {
  private readonly started = new Map<string, Place>();
  private readonly placeOf: (thread: PlacedThread) => Promise<Place>;

  constructor(placeOf: (thread: PlacedThread) => Promise<Place>) {
    this.placeOf = placeOf;
  }

  /** A job an answer names started when the answer was asked for. */
  startedIn(jobId: string, place: Place): void {
    this.started.set(jobId, place);
    const oldest = this.started.keys().next();
    if (this.started.size > JOBS_KEPT && !oldest.done)
      this.started.delete(oldest.value);
  }

  async mayPost(
    event: Pick<JobProgressEvent, "id" | "status">,
    thread: PlacedThread,
  ): Promise<boolean> {
    const now = await this.placeOf(thread);
    const then = this.started.get(event.id) ?? now;
    if (event.status === "completed" || event.status === "failed") {
      this.started.delete(event.id);
    } else if (!this.started.has(event.id)) {
      this.startedIn(event.id, now);
    }
    return stillFits(now, then);
  }

  clear(): void {
    this.started.clear();
  }
}
