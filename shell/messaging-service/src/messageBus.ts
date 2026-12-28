import type { Logger } from "@brains/utils/logger";
import type {
  MessageHandler,
  MessageWithPayload,
  IMessageBus,
  MessageBusSendRequest,
  MessageResponse,
  SubscriptionFilter,
} from "./types";
import { HandlerRegistry } from "./handler-registry";
import { createMessage, toMessageResponse } from "./message-factory";
import { MessagePublisher } from "./message-publisher";
import {
  validateMessage as validateWithSchema,
  type MessageValidationResult,
  type MessageValidationSchema,
} from "./message-validator";
import { OperationProvenanceSchema } from "@brains/contracts";
import {
  OperationContext,
  outsidePeerContent,
} from "@brains/operation-context";

/**
 * Message bus for handling messages between components
 */
export class MessageBus implements IMessageBus {
  private readonly registry = new HandlerRegistry();
  private readonly publisher: MessagePublisher;
  /** Observers of peer events, a subset of the subscribers above. */
  private readonly peerRegistry = new HandlerRegistry();
  private readonly peerPublisher: MessagePublisher;
  private readonly logger: Logger;
  private readonly operationContext: OperationContext;

  public static createFresh(
    logger: Logger,
    operationContext?: OperationContext,
  ): MessageBus {
    return new MessageBus(logger, operationContext);
  }

  private constructor(logger: Logger, operationContext?: OperationContext) {
    this.logger = logger;
    this.operationContext = operationContext ?? OperationContext.createFresh();
    this.publisher = new MessagePublisher(this.registry, logger);
    this.peerPublisher = new MessagePublisher(this.peerRegistry, logger);
  }

  /**
   * Subscribe to messages (implements IMessageBus interface)
   */
  subscribe<T = unknown, R = unknown>(
    type: string,
    handler: MessageHandler<T, R>,
    filter?: SubscriptionFilter,
  ): () => void {
    const entry = this.registry.add(type, handler, filter);

    this.logger.debug(`Registered handler for message type: ${type}`, {
      hasFilter: !!filter,
      filterTarget: filter?.target,
    });

    // Return unsubscribe function for this specific subscription
    return () => {
      this.registry.remove(type, entry);
    };
  }

  observe<T = unknown, R = unknown>(
    type: string,
    handler: MessageHandler<T, R>,
  ): () => void {
    const unsubscribe = this.subscribe(type, handler);
    const entry = this.peerRegistry.add(type, handler);
    return () => {
      unsubscribe();
      this.peerRegistry.remove(type, entry);
    };
  }

  async deliverPeer<T = unknown>(type: string, payload: T): Promise<void> {
    await this.peerPublisher.publish(
      createMessage(type, payload, "peer"),
      true,
    );
  }

  /**
   * Send a message and get response (implements IMessageBus interface)
   */
  async send<T = unknown>(
    request: MessageBusSendRequest<T>,
  ): Promise<MessageResponse> {
    const dispatch = (): ReturnType<MessagePublisher["publish"]> =>
      this.dispatchWithProvenance(request, (message) =>
        this.publisher.publish(message, request.broadcast),
      );
    // Whoever hears of an event works on its own account; whoever answers a
    // request works for the one that sent it.
    const response = await (request.broadcast
      ? outsidePeerContent(dispatch)
      : dispatch());
    return toMessageResponse(request.type, response);
  }

  /** Collect one response from every matching handler in registration order. */
  async collect<T = unknown>(
    request: MessageBusSendRequest<T>,
  ): Promise<MessageResponse[]> {
    const responses = await this.dispatchWithProvenance(request, (message) =>
      this.publisher.collect(message),
    );
    return responses.map((response) =>
      toMessageResponse(request.type, response),
    );
  }

  private dispatchWithProvenance<T, R>(
    request: MessageBusSendRequest<T>,
    dispatch: (message: MessageWithPayload<T>) => Promise<R>,
  ): Promise<R> {
    const { type, payload, sender, target, metadata } = request;
    const draft = createMessage(type, payload, sender, target, metadata);
    const current = this.operationContext.current();
    const provided = metadata?.["provenance"];
    const inherited =
      provided === undefined
        ? current?.provenance
        : OperationProvenanceSchema.parse(provided);
    const provenance = OperationProvenanceSchema.parse(
      inherited
        ? {
            ...inherited,
            causationId: current?.operationId ?? inherited.causationId,
          }
        : {
            rootJobId: draft.id,
            causationId: draft.id,
            projectionLineage: [],
            derivationDepth: 0,
          },
    );
    const message = {
      ...draft,
      metadata: { ...metadata, provenance },
    };
    return this.operationContext.run(provenance, message.id, () =>
      dispatch(message),
    );
  }

  /**
   * Validate a message against a schema
   */
  validateMessage<T>(
    message: unknown,
    schema: MessageValidationSchema<T>,
  ): MessageValidationResult<T> {
    return validateWithSchema(message, schema);
  }

  /**
   * Check if a message type has handlers
   */
  hasHandlers(messageType: string): boolean {
    return this.registry.hasHandlers(messageType);
  }

  /**
   * Unsubscribe from messages (implements IMessageBus interface)
   */
  unsubscribe<T = unknown, R = unknown>(
    type: string,
    handler: MessageHandler<T, R>,
  ): void {
    this.registry.removeHandler(type, handler);
  }

  /**
   * Clear all handlers for a specific message type
   */
  clearHandlers(messageType: string): void {
    if (this.registry.clearHandlers(messageType)) {
      this.logger.info(`Cleared all handlers for message type: ${messageType}`);
    }
  }

  /**
   * Clear all handlers
   */
  clearAllHandlers(): void {
    this.registry.clearAllHandlers();
    this.logger.info("Cleared all message handlers");
  }

  /**
   * Get the number of handlers for a message type
   */
  getHandlerCount(messageType: string): number {
    return this.registry.getHandlerCount(messageType);
  }

  /**
   * Get the number of handlers with a specific target filter
   */
  getTargetedHandlerCount(messageType: string, target: string): number {
    return this.registry.getTargetedHandlerCount(messageType, target);
  }
}
