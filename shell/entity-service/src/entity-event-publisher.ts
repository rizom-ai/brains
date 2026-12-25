import type { Channel } from "@brains/contracts";
import { broadcastChannel } from "@brains/messaging-service";
import type { Logger } from "@brains/utils/logger";
import {
  entityRenamedChannel,
  fileTextReadChannel,
  type EntityChangePayload,
} from "./entity-event-channels";
import type {
  BaseEntity,
  EntityEventBus,
  EntityMutationEventContext,
} from "./types";

/** What a lifecycle event reports about one changed entity. */
export interface EntityChange {
  entityType: string;
  entityId: string;
  entity?: BaseEntity | undefined;
  previousMetadata?: BaseEntity["metadata"] | undefined;
  eventContext?: EntityMutationEventContext | undefined;
}

/** Who and where a change came from, as an event carries it. */
function eventContextFields(
  eventContext: EntityMutationEventContext | undefined,
): Partial<EntityMutationEventContext> {
  return {
    ...(eventContext?.conversationId
      ? { conversationId: eventContext.conversationId }
      : {}),
    ...(eventContext?.channelId ? { channelId: eventContext.channelId } : {}),
    ...(eventContext?.runId ? { runId: eventContext.runId } : {}),
    ...(eventContext?.playbookStep
      ? { playbookStep: eventContext.playbookStep }
      : {}),
    ...(eventContext?.toolCallId
      ? { toolCallId: eventContext.toolCallId }
      : {}),
    ...(eventContext?.userPermissionLevel
      ? { userPermissionLevel: eventContext.userPermissionLevel }
      : {}),
    ...(eventContext?.actor ? { actor: eventContext.actor } : {}),
    ...(eventContext?.interfaceType
      ? { interfaceType: eventContext.interfaceType }
      : {}),
  };
}

/**
 * The entity lifecycle events the entity service broadcasts. Delivery is a
 * wake-up: a failure is logged, and the durable journals carry the change
 * without it. With no message bus, nothing is sent.
 */
export class EntityEventPublisher {
  private readonly messageBus: EntityEventBus | undefined;
  private readonly logger: Logger;

  constructor(messageBus: EntityEventBus | undefined, logger: Logger) {
    this.messageBus = messageBus;
    this.logger = logger;
  }

  /** Say an entry was renamed, carrying its previous id. */
  public async renamed(
    change: EntityChange & { previousId: string },
  ): Promise<void> {
    if (!this.messageBus) return;
    const { entityType, entityId, previousId, entity, eventContext } = change;
    try {
      await broadcastChannel(
        this.messageBus,
        entityRenamedChannel,
        {
          entityType,
          entityId,
          previousId,
          ...eventContextFields(eventContext),
          ...(entity ? { entity: { ...entity } } : {}),
        },
        "entity-service",
      );
    } catch (error) {
      // As for every lifecycle event: delivery is a wake-up, and the durable
      // journals carry the change without it.
      this.logger.error(
        `Failed to publish ${entityRenamedChannel.name} for ${entityType}:${entityId}`,
        error,
      );
    }
  }

  /** Say an entry is found by its file's text, for what describes or uses it. */
  public async fileTextRead(entry: {
    entityType: string;
    entityId: string;
  }): Promise<void> {
    if (!this.messageBus) return;
    try {
      await broadcastChannel(
        this.messageBus,
        fileTextReadChannel,
        entry,
        "entity-service",
      );
    } catch (error) {
      // The reading is stored; what listens catches up at its next start.
      this.logger.error(
        `Failed to publish ${fileTextReadChannel.name} for ${entry.entityType}:${entry.entityId}`,
        error,
      );
    }
  }

  /** Broadcast an entity lifecycle event via the message bus. */
  public async changed(
    channel: Channel<EntityChangePayload>,
    change: EntityChange,
  ): Promise<void> {
    if (!this.messageBus) {
      return;
    }

    const { entityType, entityId, entity, previousMetadata, eventContext } =
      change;
    this.logger.debug(`Emitting ${channel.name} for ${entityType}:${entityId}`);

    const payload: EntityChangePayload = {
      entityType,
      entityId,
      ...eventContextFields(eventContext),
      ...(entity ? { entity: { ...entity } } : {}),
      ...(previousMetadata ? { previousMetadata } : {}),
    };

    try {
      await broadcastChannel(
        this.messageBus,
        channel,
        payload,
        "entity-service",
      );
    } catch (error) {
      // Lifecycle delivery is a wake-up optimization. The durable export and
      // projection journals remain available for startup/periodic recovery.
      this.logger.error(
        `Failed to publish ${channel.name} for ${entityType}:${entityId}`,
        error,
      );
    }
  }
}
