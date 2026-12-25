import type { ActorRef, AnswerReaders } from "@brains/contracts";
import type { JobProgressEvent } from "@brains/sdk/internal/interface-runtime";
import { stillFits, type Place, type PlacedThread } from "./place-level";

/** Jobs whose place is remembered; the oldest gives way. */
const JOBS_KEPT = 1_000;

interface ProgressPlacesDeps {
  placeOf: (thread: PlacedThread) => Promise<Place>;
  /** Whether the one person in a private Matrix room is who asked. */
  isRequester: (
    person: string,
    requester: ActorRef | undefined,
  ) => Promise<boolean>;
}

/**
 * Whether a job's progress may still be posted where it was started. What it
 * says was written for whoever could read along then, so while the place is
 * open to more people it is kept back. The job itself says who they were, also
 * after a restart; of one that does not, what its answer remembers counts.
 */
export class ProgressPlaces {
  private readonly started = new Map<string, Place>();
  private readonly deps: ProgressPlacesDeps;

  constructor(deps: ProgressPlacesDeps) {
    this.deps = deps;
  }

  /** A job an answer names started when the answer was asked for. */
  startedIn(jobId: string, place: Place): void {
    this.started.set(jobId, place);
    const oldest = this.started.keys().next();
    if (this.started.size > JOBS_KEPT && !oldest.done)
      this.started.delete(oldest.value);
  }

  async mayPost(
    event: Pick<JobProgressEvent, "id" | "status" | "metadata">,
    thread: PlacedThread,
  ): Promise<boolean> {
    const { readers, requestedByActor } = event.metadata;
    const now = await this.deps.placeOf(thread);
    const then = readers
      ? await this.placeFor(readers, now, requestedByActor)
      : this.started.get(event.id);
    if (event.status === "completed" || event.status === "failed")
      this.started.delete(event.id);
    return then !== undefined && stillFits(now, then);
  }

  clear(): void {
    this.started.clear();
  }

  private async placeFor(
    readers: AnswerReaders,
    now: Place,
    requester: ActorRef | undefined,
  ): Promise<Place> {
    if (readers.kind === "place")
      return {
        kind: "shared",
        audience: {
          permissionLevel: readers.permissionLevel,
          directMessages: false,
          ...(readers.groupId && { groupId: readers.groupId }),
        },
      };
    const person = now.kind === "private" ? now.person : undefined;
    return person && (await this.deps.isRequester(person, requester))
      ? { kind: "private", person }
      : { kind: "private" };
  }
}
