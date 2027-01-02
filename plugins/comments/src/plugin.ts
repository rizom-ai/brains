import {
  COMMENT_ENTITY_TYPE,
  COMMENT_FOLLOWING_INTERFACES,
  commentActContract,
  commentFollowContract,
  commentListContract,
  commentOpenThreadsContract,
  commentProposeContract,
  commentWaitContract,
  type CommentActResponse,
  type CommentListResponse,
  type CommentProposalOutcome,
  type CommentThread,
} from "@brains/contracts";
import {
  defineServicePlugin,
  SdkError,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  SYSTEM_CHANNELS,
  entityCreatedChannel,
  entityDeletedChannel,
  entityRenamedChannel,
  entityUpdatedChannel,
  internalFullScope,
  serviceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { comment } from "./entity/comment-entity";
import { commentFieldsSchema } from "./entity/schema";
import {
  COMMENTS_WORKSPACE_ID,
  registerCommentsWorkspace,
} from "./lib/comments-workspace";
import { ThreadFeed } from "./lib/thread-feed";
import {
  COMMENTS_INSTRUCTIONS,
  commentOperations,
  commentsComment,
  commentsList,
  commentsReopen,
  commentsReply,
  commentsResolve,
  type CommentOperations,
} from "./lib/agent-operations";
import { CommentRefusal, ThreadStore } from "./lib/thread-store";

interface CommentsState {
  operations: CommentOperations;
}

const commentsConfigSchema: z.ZodObject<Record<string, never>> = z.object({});

/** How long a wait for news is held before it answers with nothing new. */
const WAIT_MS = 25_000;
const SYSTEM_SCOPE = internalFullScope(
  "a changed entry is read to keep its threads with their passages",
);

/** A refusal is for the person who asked: the bus passes on only a message marked as safe to show. */
async function answering<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof CommentRefusal) {
      throw new SdkError(error.reason, {
        publicMessage: error.message,
        cause: error,
      });
    }
    throw error;
  }
}

/**
 * The comment type and the service that keeps threads. People reach it
 * where the brain is served. Threads follow their entries in whichever
 * process an entry changed: imports run on the worker, saves on the web
 * process.
 */
export const commentsPackage: ServicePackageDefinition<
  typeof commentsConfigSchema
> = defineServicePlugin(
  {
    id: "comments",
    config: commentsConfigSchema,
    entities: [comment],
    setup: (context): CommentsState => {
      const runtime = serviceRuntime(context);
      const store = new ThreadStore({
        reads: runtime.entityReads,
        writes: runtime.entityWrites,
        now: (): Date => new Date(),
      });

      /** A thread that cannot follow must never fail the write it follows. */
      const following =
        <T>(what: string, work: (payload: T) => Promise<unknown>) =>
        async ({ payload }: { payload: T }): Promise<void> => {
          try {
            await work(payload);
          } catch (error) {
            runtime.logger.warn(`Comments could not follow ${what}`, {
              error: getErrorMessage(error),
            });
          }
        };

      // Execution listeners run once, in the process that made the change.
      runtime.listen(
        entityUpdatedChannel,
        following(
          "a changed entry",
          async ({ entityType, entityId, interfaceType }) => {
            if (entityType === COMMENT_ENTITY_TYPE) return;
            // As stored: what a writer passed may be the body or the document.
            const entry = await runtime.entityReads.getEntity({
              entityType,
              id: entityId,
              visibilityScope: SYSTEM_SCOPE,
              source: true,
            });
            if (entry) {
              await store.entryChanged(
                entry,
                entry.content,
                interfaceType !== undefined &&
                  COMMENT_FOLLOWING_INTERFACES.includes(interfaceType),
              );
            }
          },
        ),
        { mode: "execution" },
      );
      runtime.listen(
        entityRenamedChannel,
        following("a renamed entry", ({ entityType, previousId, entityId }) =>
          store.entryRenamed(entityType, previousId, entityId),
        ),
        { mode: "execution" },
      );
      runtime.listen(
        entityDeletedChannel,
        following("a removed entry", async ({ entityType, entityId }) => {
          if (entityType === COMMENT_ENTITY_TYPE) return;
          await store.entryRemoved(entityType, entityId);
        }),
        { mode: "execution" },
      );

      // Whatever reads a conversation proposes from the process it runs in.
      runtime.answer(
        commentProposeContract,
        async ({ request }): Promise<{ outcome: CommentProposalOutcome }> => ({
          outcome: await store.propose(request),
        }),
        { everyProcess: true },
      );

      const state: CommentsState = {
        operations: commentOperations({
          store,
          nameOf: async (userId) =>
            (await runtime.auth()?.listUsers())?.find(
              (user) => user.userId === userId,
            )?.displayName,
        }),
      };
      if (runtime.executionOnly) return state;

      // Studio runs in the web process, which alone has a ready phase.
      runtime.ready(async () => {
        await registerCommentsWorkspace(runtime, {
          store,
          titleOf: (entry) => runtime.entityShapes.displayTitle(entry),
          entityTypes: () => runtime.entityReads.getEntityTypes(),
        });
      });
      // Registered with or without Studio, so withdrawn either way.
      context.lifecycle.onCleanup(async () => {
        await runtime.studio.unregister(COMMENTS_WORKSPACE_ID);
      });

      // Once the startup import has put every stored file's thread in place.
      runtime.listen(SYSTEM_CHANNELS.startupContentSettled, async () => {
        const narrowed = await store.narrowProposals((id, error) =>
          runtime.logger.warn(
            "A comment suggestion stays readable by the team",
            { id, error: getErrorMessage(error) },
          ),
        );
        if (narrowed > 0) {
          runtime.logger.info(
            `Restricted ${narrowed} comment suggestions to the people they are for`,
          );
        }
      });

      // Whoever has an entry open hears of a thread changed in any process.
      const feed = new ThreadFeed();
      const told = following(
        "a changed thread",
        async (payload: { entityType: string; entity?: unknown }) => {
          if (payload.entityType !== COMMENT_ENTITY_TYPE) return;
          const fields = commentFieldsSchema.safeParse(
            z.object({ metadata: z.unknown() }).safeParse(payload.entity).data
              ?.metadata,
          );
          if (fields.success) {
            feed.tell(fields.data.targetType, fields.data.targetId);
          }
        },
      );
      runtime.listen(entityCreatedChannel, told, { mode: "observe" });
      runtime.listen(entityUpdatedChannel, told, { mode: "observe" });
      runtime.listen(entityDeletedChannel, told, { mode: "observe" });
      runtime.listen(SYSTEM_CHANNELS.shuttingDown, () => feed.close(), {
        mode: "observe",
      });

      runtime.answer(
        commentListContract,
        ({ request }): Promise<CommentListResponse> =>
          answering(async () => ({
            seen: await feed.wait(
              request.entityType,
              request.entityId,
              undefined,
              0,
            ),
            threads: await store.list(
              request.entityType,
              request.entityId,
              request.person,
            ),
            proposals: await store.proposals(
              request.entityType,
              request.entityId,
              request.person,
            ),
          })),
      );
      runtime.answer(
        commentActContract,
        ({ request }): Promise<CommentActResponse> =>
          answering(async () => ({
            thread: await store.act(request.action, request.person),
          })),
      );
      runtime.answer(
        commentOpenThreadsContract,
        async ({ request }): Promise<{ threads: CommentThread[] }> => ({
          threads: await store.openThreads(
            request.entityType,
            request.entityId,
          ),
        }),
      );
      runtime.answer(
        commentWaitContract,
        async ({ request }): Promise<{ seen: string }> => ({
          seen: await feed.wait(
            request.entityType,
            request.entityId,
            request.seen,
            WAIT_MS,
          ),
        }),
      );
      runtime.answer(
        commentFollowContract,
        async ({ request }): Promise<{ moved: number }> => ({
          moved: await store.follow(
            request.entityType,
            request.entityId,
            request.before,
            request.after,
          ),
        }),
      );
      return state;
    },
  },
  {
    instructions: () => COMMENTS_INSTRUCTIONS,
    // The brain reads and writes comments for whoever asks, as that person.
    operations: (context) => {
      const { operations } = context.state;
      return [
        commentsList.bind(context, ({ caller, input }) =>
          answering(() => operations.list(caller, input)),
        ),
        commentsComment.bind(context, ({ caller, input }) =>
          answering(() => operations.comment(caller, input)),
        ),
        commentsReply.bind(context, ({ caller, input }) =>
          answering(() => operations.reply(caller, input)),
        ),
        commentsResolve.bind(context, ({ caller, input }) =>
          answering(() => operations.settle(caller, "resolve", input)),
        ),
        commentsReopen.bind(context, ({ caller, input }) =>
          answering(() => operations.settle(caller, "reopen", input)),
        ),
      ];
    },
  },
);
