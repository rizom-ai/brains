import {
  discussionDetailContract,
  discussionObservedContract,
} from "@brains/contracts";
import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  internalFullScope,
  serviceRuntime,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { discussionEntity } from "./entity/discussion-entity";
import {
  DISCUSSION_ENTITY_TYPE,
  discussionSchema,
  type DiscussionEntity,
} from "./entity/schema";
import { DiscussionInboxSource, type DiscussionComments } from "./inbox-source";
import { DiscussionKeeper, type DiscussionStore } from "./keeper";

export const discussionsConfigSchema: z.ZodObject<Record<string, never>> =
  z.object({});

/** What the package holds once set up. */
export interface DiscussionsState {
  readonly keeper: DiscussionKeeper;
}

/** The most threads the Inbox reads at once. */
const LIST_LIMIT = 500;

/**
 * Discussions in the brain's entities. Reads pass the restricted scope
 * explicitly: an unscoped read fails closed to public and would never find
 * them.
 */
function entityStore(runtime: ServiceRuntime): DiscussionStore {
  const scope = internalFullScope(
    "discussions are the Anchor's attention list",
  );
  return {
    get: async (id): Promise<DiscussionEntity | undefined> =>
      (await runtime.reportEntityService.getEntity(
        { entityType: DISCUSSION_ENTITY_TYPE, id, visibilityScope: scope },
        discussionSchema,
      )) ?? undefined,
    listUndismissed: () =>
      runtime.reportEntityService.listEntities(
        {
          entityType: DISCUSSION_ENTITY_TYPE,
          options: {
            limit: LIST_LIMIT,
            sortFields: [{ field: "updated", direction: "desc" }],
            filter: { metadata: { dismissed: false }, visibilityScope: scope },
          },
        },
        discussionSchema,
      ),
    save: async (entity): Promise<void> => {
      await runtime.entityWrites.upsertEntity({ entity });
    },
  };
}

/** A thread's comments from whichever source answers with them. */
function commentsFromSources(runtime: ServiceRuntime): DiscussionComments {
  return async (request) => {
    const result = await runtime.messaging.gather(
      discussionDetailContract,
      request,
    );
    if (result.status !== "answered") return undefined;
    return result.answers.find((answer) => answer.comments !== undefined)
      ?.comments;
  };
}

/**
 * Discussions of the brain's work elsewhere: sources (such as
 * `hacker-news`) hand over threads that link to the brain's domains, which
 * are kept as restricted `discussion` entities and listed in the Inbox
 * while they are new or have unseen comments. It knows no platform; each
 * source brings its own.
 */
export function createDiscussionsPackage(): ServicePackageDefinition<
  typeof discussionsConfigSchema
> {
  return defineServicePlugin({
    id: "discussions",
    config: discussionsConfigSchema,
    entities: [discussionEntity],
    setup: (context): DiscussionsState => {
      const runtime = serviceRuntime(context);
      const keeper = new DiscussionKeeper({ store: entityStore(runtime) });
      runtime.inboxSource(
        new DiscussionInboxSource({
          keeper,
          comments: commentsFromSources(runtime),
        }),
      );
      // Only an acknowledgement tells the source the thread is kept; a
      // failure leaves it to be handed over again.
      runtime.answer(discussionObservedContract, async ({ request }) => {
        await keeper.observe(request);
        return {};
      });
      return { keeper };
    },
  });
}
