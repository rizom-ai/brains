import { z } from "@brains/utils/zod";
import {
  commentActContract,
  commentThreadSchema,
  commentWaitContract,
  type CommentAction,
  type CommentThread,
} from "@brains/contracts";
import { jsonWrite, type StudioRequests } from "./api-request";

/** An entry's threads of comments, as the signed-in person may see them. */
export interface EntryComments {
  /** Whether this brain keeps comments at all. */
  available: boolean;
  seen?: string | undefined;
  threads: CommentThread[];
  /** What the brain proposes as threads, for this person to accept or dismiss. */
  proposals: CommentThread[];
  me: string;
  admin: boolean;
}
const entryCommentsSchema: z.ZodType<EntryComments> = z.object({
  available: z.boolean(),
  seen: z.string().min(1).max(100).optional(),
  threads: z.array(commentThreadSchema),
  proposals: z.array(commentThreadSchema),
  me: z.string(),
  admin: z.boolean(),
});

/** The comments on an entry. */
export class StudioCommentsApi {
  private readonly requests: StudioRequests;

  constructor(requests: StudioRequests) {
    this.requests = requests;
  }

  /** The comments on an entry, and what this reader may do with them. */
  async fetchComments(
    entityType: string,
    entityId: string,
    signal: AbortSignal,
  ): Promise<EntryComments> {
    const query = new URLSearchParams({ type: entityType, id: entityId });
    return entryCommentsSchema.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path(`comments?${query}`),
        {
          signal,
        },
      ),
    );
  }

  /** Resolves when the entry's comments changed since `seen`, or after a while. */
  async waitForComments(
    entityType: string,
    entityId: string,
    seen: string | undefined,
    signal: AbortSignal,
  ): Promise<string> {
    const query = new URLSearchParams({
      type: entityType,
      id: entityId,
      ...(seen && { seen }),
    });
    return commentWaitContract.response.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path(`comment-news?${query}`),
        {
          signal,
        },
      ),
    ).seen;
  }

  /**
   * Open, answer, resolve, reopen, attach or remove a thread of comments;
   * accept or dismiss one the brain proposes.
   */
  async commentAct(
    action: CommentAction,
    principal?: string,
  ): Promise<CommentThread | undefined> {
    const init = jsonWrite(action);
    if (principal) {
      const headers = new Headers(init.headers);
      headers.set("X-Studio-Principal", principal);
      init.headers = headers;
    }
    return commentActContract.response.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path("comments"),
        init,
      ),
    ).thread;
  }
}
