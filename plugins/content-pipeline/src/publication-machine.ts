import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { PublishStatus } from "./schemas/publishable";

export type PublicationStep =
  | "queue"
  | "remove"
  | "retry"
  | "publish"
  | "sendAgain"
  | "enqueue"
  | "hold"
  | "fail"
  | "doubt"
  | "clearDoubt"
  | "recordSent";

/**
 * What happens to a publishable entry's status. An operator, the scheduler
 * and an edit can each change it at any time, so every write is made on the
 * current version and only when that version's status allows the step.
 */
export const publicationMachine: StateMachine<PublishStatus, PublicationStep> =
  defineStateMachine({
    name: "publication",
    // An entry can arrive from a file in any of them.
    initial: ["draft", "queued", "published", "failed", "unconfirmed"],
    states: ["draft", "queued", "published", "failed", "unconfirmed"],
    steps: {
      // What an operator asks for.
      queue: { from: ["draft"], to: "queued" },
      remove: { from: ["queued"], to: "draft" },
      retry: { from: ["failed"], to: "queued" },
      publish: { from: ["draft", "queued", "failed"], to: "published" },
      /** What may already have gone out is sent by no other step. */
      sendAgain: { from: ["unconfirmed"], to: "published" },
      // What the pipeline does.
      /** A queue or retry request, or one made twice. */
      enqueue: { from: ["draft", "queued", "failed"], to: "queued" },
      /** Whether or when to publish it is not known: its owner decides. */
      hold: { from: ["queued"], to: "failed" },
      /** What is out is out: a late failure does not take that back. */
      fail: { from: ["draft", "queued", "failed"], to: "failed" },
      /** The provider may have taken it, and nobody knows. */
      doubt: {
        from: ["draft", "queued", "failed", "unconfirmed"],
        to: "unconfirmed",
      },
      /** The provider never had it, and refused it when it was sent again. */
      clearDoubt: { from: ["unconfirmed"], to: "failed" },
      /** The provider answered, whatever the entry says by now. */
      recordSent: {
        from: ["draft", "queued", "published", "failed", "unconfirmed"],
        to: "published",
      },
    },
  });

/** The status a publication step leads to, or undefined when refused. */
export function nextPublicationStatus(
  metadata: Record<string, unknown>,
  step: PublicationStep,
): PublishStatus | undefined {
  const status = metadata["status"] ?? "draft";
  return publicationMachine.is(status)
    ? publicationMachine.next(status, step)
    : undefined;
}
