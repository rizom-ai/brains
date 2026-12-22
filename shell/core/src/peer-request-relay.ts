import { matrixEncryptContract } from "@brains/contracts";
import type { IMessageBus } from "@brains/messaging-service";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import type { PeerChannel } from "./peer-event-relay";

/**
 * Requests only the web process can answer, which a job in the worker may
 * need: the bot's Matrix crypto lives in one process.
 */
const RELAYED_REQUESTS: readonly string[] = [matrixEncryptContract.name];

const REQUEST = "peer:request";
const RESPONSE = "peer:response";

const requestSchema = z.object({
  id: z.string(),
  type: z.string(),
  payload: z.unknown(),
  sender: z.string(),
});
const responseSchema = z.object({
  id: z.string(),
  response: z.union([
    z.object({ success: z.literal(true), data: z.unknown() }),
    z.object({
      success: z.literal(false),
      error: z.string().optional(),
      code: z.string().optional(),
    }),
  ]),
});
type PeerResponse = z.output<typeof responseSchema>["response"];

/**
 * In the worker: ask the web process what only it can answer, and hand the
 * answer back on this process's bus. No answer in time is a failure, so the
 * job that asked is tried again as any failed job is.
 */
export function forwardRequestsToPeer(
  messageBus: Pick<IMessageBus, "subscribe">,
  channel: PeerChannel,
  options: { timeoutMs: number },
): () => void {
  const waiting = new Map<string, (response: PeerResponse) => void>();
  const releases = RELAYED_REQUESTS.map((type) =>
    messageBus.subscribe(type, (message) => {
      const id = crypto.randomUUID();
      return new Promise<PeerResponse>((resolve) => {
        const settle = (response: PeerResponse): void => {
          clearTimeout(timer);
          waiting.delete(id);
          resolve(response);
        };
        const timer = setTimeout(
          () =>
            settle({
              success: false,
              error: `${type} was not answered by the web process`,
            }),
          options.timeoutMs,
        );
        waiting.set(id, settle);
        channel.send({
          type: REQUEST,
          payload: {
            id,
            type,
            payload: message.payload,
            sender: message.source,
          },
        });
      });
    }),
  );
  releases.push(
    channel.onEvent((event) => {
      if (event.type !== RESPONSE) return;
      const answer = responseSchema.safeParse(event.payload);
      if (answer.success) {
        waiting.get(answer.data.id)?.(answer.data.response);
      }
    }),
  );
  return (): void => {
    for (const release of releases.splice(0)) release();
  };
}

/** In the web process: answer the worker with what this process's owner says. */
export function answerPeerRequests(
  messageBus: Pick<IMessageBus, "send">,
  channel: PeerChannel,
  logger: Logger,
): () => void {
  return channel.onEvent((event) => {
    if (event.type !== REQUEST) return;
    const asked = requestSchema.safeParse(event.payload);
    if (!asked.success || !RELAYED_REQUESTS.includes(asked.data.type)) return;
    const { id, type, payload, sender } = asked.data;
    const reply = (response: unknown): void =>
      channel.send({ type: RESPONSE, payload: { id, response } });
    void messageBus.send({ type, payload, sender }).then(
      (response) =>
        reply(
          "success" in response
            ? response
            : { success: false, error: `Nothing answers ${type}` },
        ),
      (error: unknown) => {
        logger.warn(`Failed to answer a peer's ${type}`, {
          error: getErrorMessage(error),
        });
        reply({ success: false, error: `${type} failed` });
      },
    );
  });
}
