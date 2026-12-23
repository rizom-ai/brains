import { coerceConversationMetadata } from "./metadata";

/**
 * On an answer given at the admin level: the lowest level that may read
 * everything it was made from. Absent when that is not known, and then the
 * level it was given at counts.
 */
export const ANSWER_LEVEL_METADATA_KEY = "answerLevel" as const;

interface StoredMessage {
  id: string;
  role: string;
  metadata?: unknown;
}

/** Whether what an answer was made from is known to be the team's to read. */
export function isTeamReadableAnswer(
  message: Pick<StoredMessage, "metadata">,
): boolean {
  const metadata = coerceConversationMetadata(message.metadata);
  const level =
    metadata[ANSWER_LEVEL_METADATA_KEY] ?? metadata["userPermissionLevel"];
  return level === "public" || level === "trusted";
}

/**
 * The messages that stay with the owner of a chat others can read: each
 * answer that may hold what the team cannot see, and the question it answers.
 * Messages are in the order they were written.
 */
export function heldMessageIds(
  messages: readonly StoredMessage[],
): ReadonlySet<string> {
  const { held } = messages.reduceRight(
    (state, message) => {
      if (message.role === "user") {
        if (state.answerHeld) state.held.add(message.id);
        return { ...state, answerHeld: false };
      }
      if (isTeamReadableAnswer(message)) return state;
      state.held.add(message.id);
      return { ...state, answerHeld: true };
    },
    { held: new Set<string>(), answerHeld: false },
  );
  return held;
}
