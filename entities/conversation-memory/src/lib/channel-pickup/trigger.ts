import {
  matchSpaceSelector,
  conversationMessageMetadataSchema,
  type ClassRuntimeStateStore,
  type ConversationMessageAddedPayload,
  type EnqueueJobRequest,
  type JobProgressEvent,
  type ServiceConversations,
} from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { SUMMARY_PLUGIN_ID } from "../constants";
import type { ChannelBookmark } from "./bookmark";
import { pickupState } from "./pickup-machine";

export const CHANNEL_ACTION_ITEMS_JOB_TYPE = "channel-action-items";

/** The job's type as the queue records it, prefixed with the plugin id. */
const QUEUED_JOB_TYPE = `${SUMMARY_PLUGIN_ID}:${CHANNEL_ACTION_ITEMS_JOB_TYPE}`;
const KEY_PREFIX = `${CHANNEL_ACTION_ITEMS_JOB_TYPE}:`;

export const channelPickupJobDataSchema: z.ZodObject<{
  conversationId: z.ZodString;
}> = z.object({ conversationId: z.string().min(1) });

export type ChannelPickupJobData = z.output<typeof channelPickupJobDataSchema>;

/**
 * The pickup job for one conversation. `skip` keeps one pending job per
 * conversation; a message arriving while it runs queues the next.
 */
export function channelPickupJob(conversationId: string): {
  type: typeof CHANNEL_ACTION_ITEMS_JOB_TYPE;
  data: ChannelPickupJobData;
  options: NonNullable<EnqueueJobRequest["options"]>;
} {
  const key = `${KEY_PREFIX}${conversationId}`;
  return {
    type: CHANNEL_ACTION_ITEMS_JOB_TYPE,
    data: { conversationId },
    options: {
      deduplication: "skip",
      deduplicationKey: key,
      // Woken by a message, but not a step of handling it: detached, the
      // job is its own operation, so its completion is published and the
      // web process posts the notice.
      detached: true,
      source: SUMMARY_PLUGIN_ID,
      metadata: {
        operationType: "data_processing",
        operationTarget: key,
        pluginId: SUMMARY_PLUGIN_ID,
      },
    },
  };
}

/**
 * The conversation a job progress event reports a finished pickup for. The
 * web process hears every process's job completions, so this is how it
 * learns a worker's pickup recorded notices to post.
 */
export function finishedPickupOf(event: JobProgressEvent): string | undefined {
  const { status, jobDetails, metadata } = event;
  if (status !== "completed" || jobDetails?.jobType !== QUEUED_JOB_TYPE) {
    return undefined;
  }
  const target = metadata.operationTarget;
  return target?.startsWith(KEY_PREFIX)
    ? target.slice(KEY_PREFIX.length)
    : undefined;
}

export interface ChannelTriggerDeps {
  conversations: Pick<
    ServiceConversations,
    "list" | "countMessages" | "getMessages"
  >;
  /** The brain's configured spaces, e.g. "discord:<channel id>". */
  spaces: readonly string[];
  bookmarks: ClassRuntimeStateStore<ChannelBookmark>;
  enqueue: (conversationId: string) => Promise<void>;
}

/**
 * Whether a stored message was said in a space, as the chat interface
 * recorded it: a configured one, a room the brain keeps, or a room about an
 * entry.
 */
function inSpace(metadata: unknown, spaces: readonly string[]): boolean {
  const parsed = conversationMessageMetadataSchema.safeParse(metadata ?? {});
  if (!parsed.success) return false;
  const { spaceId, keptRoom, commentsFor } = parsed.data;
  if (spaceId === undefined) return false;
  return (
    keptRoom === true ||
    // A room about an entry, read for comments on it.
    commentsFor !== undefined ||
    spaces.some((selector) => matchSpaceSelector(selector, spaceId))
  );
}

/** A message was stored: queue its conversation's pickup when it is in a space. */
export async function wakeUpChannel(
  deps: ChannelTriggerDeps,
  message: ConversationMessageAddedPayload,
): Promise<void> {
  if (!inSpace(message.metadata, deps.spaces)) return;
  await deps.enqueue(message.conversationId);
}

/** How many conversations one catch-up looks at, newest active first. */
const CATCH_UP_LIMIT = 500;

/**
 * Queue the pickup for every space conversation with messages past its
 * bookmark, so a lost wake-up only delays a batch.
 */
export async function catchUpChannels(
  deps: ChannelTriggerDeps,
): Promise<string[]> {
  const conversations = await deps.conversations.list({
    limit: CATCH_UP_LIMIT,
  });
  const behind = await Promise.all(
    conversations.map(async (conversation) => {
      const [count, bookmark] = await Promise.all([
        deps.conversations.countMessages(conversation.id),
        deps.bookmarks.get(conversation.id),
      ]);
      if (pickupState(bookmark, count, { now: new Date() }) === "read") {
        return [];
      }
      const [latest] = await deps.conversations.getMessages(conversation.id, {
        range: { start: count, end: count },
      });
      return inSpace(latest?.metadata, deps.spaces) ? [conversation.id] : [];
    }),
  );
  const queued = behind.flat();
  await Promise.all(queued.map((id) => deps.enqueue(id)));
  return queued;
}
