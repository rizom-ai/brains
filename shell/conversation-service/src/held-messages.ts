import { readFromBrains } from "@brains/contracts";
import { coerceConversationMetadata } from "./metadata";

/**
 * On an answer given at the admin level: the lowest level that may read
 * everything it was made from. Absent when that is not known, and then the
 * level it was given at counts.
 */
export const ANSWER_LEVEL_METADATA_KEY = "answerLevel" as const;

/**
 * On an answer made from records kept for people groups: the groups. It is
 * theirs, whatever level it was given at. A set beside `groupId`, which says
 * whose room a message was said in.
 */
export const GROUP_RECORDS_METADATA_KEY = "groupRecordsOf" as const;

/**
 * On an answer that may hold what other brains shared with this one: their
 * domains. It was made from a copy, from a brain's own answer or from an
 * entry written from either, or in a conversation where an earlier answer
 * was. Their owners consented to this brain alone, so nothing is made from
 * the answer that this brain would share onward. The first answers so marked
 * hold `true`, and name no brain.
 */
export const FROM_SHARED_COPY_METADATA_KEY = "fromSharedCopy" as const;

/**
 * On an answer whose own turn read what other brains shared: their domains.
 * Only these mark the answers after them: one marked for an earlier answer
 * alone passes nothing on, so the effect ends when the last real read leaves
 * the history.
 */
export const READ_SHARED_COPY_METADATA_KEY = "readSharedCopy" as const;

interface StoredMessage {
  id: string;
  role: string;
  metadata?: unknown;
}

/** The groups whose own records an answer was made from. */
export function groupRecordsOf(
  message: Pick<StoredMessage, "metadata">,
): string[] {
  const groups = coerceConversationMetadata(message.metadata)[
    GROUP_RECORDS_METADATA_KEY
  ];
  if (groups === undefined) return [];
  // Anything but a list names a group nobody is in.
  return Array.isArray(groups) ? groups.map(String) : [String(groups)];
}

/** Whether an answer may hold what another brain shared with this one. */
export function isFromSharedCopy(
  message: Pick<StoredMessage, "metadata">,
): boolean {
  return (
    coerceConversationMetadata(message.metadata)[
      FROM_SHARED_COPY_METADATA_KEY
    ] !== undefined
  );
}

/** The brains whose shared content an answer may hold, by domain. */
export function sharedContentBrains(
  message: Pick<StoredMessage, "metadata">,
): string[] {
  return readFromBrains(
    coerceConversationMetadata(message.metadata)[FROM_SHARED_COPY_METADATA_KEY],
  );
}

/** What an answer says of other brains' content, which a copy of it says too. */
export function sharedContentMetadata(
  message: Pick<StoredMessage, "metadata">,
): Record<string, unknown> {
  const metadata = coerceConversationMetadata(message.metadata);
  return Object.fromEntries(
    [FROM_SHARED_COPY_METADATA_KEY, READ_SHARED_COPY_METADATA_KEY]
      .filter((key) => metadata[key] !== undefined)
      .map((key) => [key, metadata[key]]),
  );
}

/** The brains whose shared content an answer's own turn read, by domain. */
export function brainsReadFor(
  message: Pick<StoredMessage, "metadata">,
): string[] {
  return readFromBrains(
    coerceConversationMetadata(message.metadata)[READ_SHARED_COPY_METADATA_KEY],
  );
}

/** Whether what an answer was made from is known to be the team's to read. */
export function isTeamReadableAnswer(
  message: Pick<StoredMessage, "metadata">,
): boolean {
  const metadata = coerceConversationMetadata(message.metadata);
  const level =
    metadata[ANSWER_LEVEL_METADATA_KEY] ?? metadata["userPermissionLevel"];
  return (
    (level === "public" || level === "trusted") &&
    groupRecordsOf(message).length === 0
  );
}

/**
 * The messages that stay with the owner of a chat others can read: each
 * answer that may hold what the team cannot see, and the question it answers.
 * Messages are in the order they were written.
 */
export function heldMessageIds(
  messages: readonly StoredMessage[],
): ReadonlySet<string> {
  return withQuestions(messages, isTeamReadableAnswer);
}

/**
 * Each answer made from the records of a group outside these, and the
 * question it answers: for someone in these groups now, reading alone. For
 * any other reader there are none.
 */
export function groupHeldMessageIds(
  messages: readonly StoredMessage[],
  memberGroupIds: readonly string[],
): ReadonlySet<string> {
  return withQuestions(messages, (message) =>
    groupRecordsOf(message).every((id) => memberGroupIds.includes(id)),
  );
}

/** The answers that may not be read, each with the question before it. */
function withQuestions(
  messages: readonly StoredMessage[],
  isReadable: (answer: StoredMessage) => boolean,
): ReadonlySet<string> {
  const { held } = messages.reduceRight(
    (state, message) => {
      if (message.role === "user") {
        if (state.answerHeld) state.held.add(message.id);
        return { ...state, answerHeld: false };
      }
      if (isReadable(message)) return state;
      state.held.add(message.id);
      return { ...state, answerHeld: true };
    },
    { held: new Set<string>(), answerHeld: false },
  );
  return held;
}
