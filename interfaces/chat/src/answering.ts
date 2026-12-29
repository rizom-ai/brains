import { AsyncLocalStorage } from "node:async_hooks";
import { ROOM_ANSWER_MARK } from "@brains/contracts";

const answering = new AsyncLocalStorage<string>();

/** Whatever this posts answers that message. */
export function answeringTo<T>(
  messageId: string,
  turn: () => Promise<T>,
): Promise<T> {
  return answering.run(messageId, turn);
}

/** Says of a message in a Matrix room which one it answers, if any. */
export function answerMark(): Record<string, string> {
  const messageId = answering.getStore();
  return messageId ? { [ROOM_ANSWER_MARK]: messageId } : {};
}
