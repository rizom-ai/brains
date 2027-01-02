import { getErrorMessage } from "@brains/utils/error";
import { neverConnected } from "@brains/utils/never-connected";

/**
 * What became of a publish that did not end well. Either it did not go out,
 * which a provider says by throwing a `PublishNotSentError`, and publishing
 * it again is safe. Or nobody knows, which is every other error: the
 * provider may have taken it and its answer got lost. The publish pipeline
 * then says that it may already have gone out, and sends it again only when
 * a person decides to.
 */
const NOT_SENT = "PublishNotSentError";

/** A publish that certainly did not go out. */
export class PublishNotSentError extends Error {
  /**
   * Why, in words the person who published it reads. Without it they read
   * only that it could not be published, and the message is for the log: what
   * a provider answers can name hosts and credentials.
   */
  readonly publicMessage: string | undefined;

  constructor(
    message: string,
    options?: ErrorOptions & { publicMessage?: string | undefined },
  ) {
    super(message, options);
    this.name = NOT_SENT;
    this.publicMessage = options?.publicMessage;
  }
}

/** The brain's own refusal, for a reason whoever published it can correct. */
export function publishRefusal(reason: string): PublishNotSentError {
  return new PublishNotSentError(reason, { publicMessage: reason });
}

/** By name: the error can come from a package with a copy of its own. */
export function isPublishNotSent(error: unknown): boolean {
  return error instanceof Error && error.name === NOT_SENT;
}

/** Why it did not go out, if the person who published it may read that. */
export function publishRefusalReason(error: unknown): string | undefined {
  return error instanceof Error &&
    isPublishNotSent(error) &&
    "publicMessage" in error &&
    typeof error.publicMessage === "string"
    ? error.publicMessage
    : undefined;
}

function notSent(error: unknown): Error {
  return error instanceof Error && isPublishNotSent(error)
    ? error
    : new PublishNotSentError(getErrorMessage(error), { cause: error });
}

/**
 * What a provider does before the one call that cannot be taken back, such
 * as checking the entry or uploading its image: whatever goes wrong in it,
 * the publish did not go out.
 */
export async function beforePublishing<T>(
  work: () => T | Promise<T>,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw notSent(error);
  }
}

/** Refused, and so not taken. A timeout (408) and a conflict with a request
 * still running (409) say nothing of the publish itself. */
function refuses(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 409;
}

/**
 * The error to throw for that one call, from what it threw and the HTTP
 * status it was answered with, if any: not sent when it was refused or never
 * connected, otherwise unknown and passed on as it is.
 */
export function publishCallError(error: unknown, status?: number): unknown {
  return (status !== undefined && refuses(status)) || neverConnected(error)
    ? notSent(error)
    : error;
}
