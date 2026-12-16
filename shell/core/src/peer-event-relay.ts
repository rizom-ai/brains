import { ENTITY_CHANNELS, inboxChangedChannel } from "@brains/contracts";
import type { IMessageBus } from "@brains/messaging-service";
import type { Logger } from "@brains/utils/logger";

/** An event one process of the runtime tells the others. */
export interface PeerEvent {
  type: string;
  payload: unknown;
}

/** This process's end of the line to the runtime's other processes. */
export interface PeerChannel {
  send(event: PeerEvent): void;
  onEvent(listener: (event: PeerEvent) => void): () => void;
}

/** Entity writes and Inbox changes made outside the entity store. */
const RELAYED_CHANNELS: readonly string[] = [
  ENTITY_CHANNELS.created,
  ENTITY_CHANNELS.updated,
  ENTITY_CHANNELS.deleted,
  ENTITY_CHANNELS.renamed,
  inboxChangedChannel.name,
];

/**
 * Tell the runtime's other processes about this process's entity changes, and
 * hand theirs to this process's observers. An ordinary subscriber never sees a
 * peer event, so work runs once, where the change was made; a relayed event is
 * never relayed again, because the relay subscribes rather than observes.
 */
export function relayPeerEvents(
  messageBus: IMessageBus,
  channel: PeerChannel,
  logger: Logger,
): () => void {
  const subscriptions: Array<() => void> = [];
  const dispose = (): void => {
    for (const unsubscribe of subscriptions.splice(0)) {
      try {
        unsubscribe();
      } catch (error) {
        logger.warn("Failed to detach peer subscription", { error });
      }
    }
  };
  try {
    for (const type of RELAYED_CHANNELS) {
      subscriptions.push(
        messageBus.subscribe(type, (message) => {
          channel.send({ type, payload: message.payload });
          return { success: true };
        }),
      );
    }
    subscriptions.push(
      channel.onEvent((event) => {
        if (!RELAYED_CHANNELS.includes(event.type)) return;
        void messageBus
          .deliverPeer(event.type, event.payload)
          .catch((error) => {
            logger.warn(`Failed to deliver peer event ${event.type}`, {
              error,
            });
          });
      }),
    );
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
