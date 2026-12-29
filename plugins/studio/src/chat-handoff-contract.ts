export interface StudioChatHandoff {
  readonly sourceId: string;
  readonly itemId: string;
  readonly label: string;
  readonly prompt: string;
}

interface StudioChatHandoffState {
  readonly studioChatHandoff: {
    readonly version: 1;
    readonly sourceId: string;
    readonly itemId: string;
    readonly label: string;
    readonly prompt: string;
  };
}

export function createStudioChatHandoffState(
  sourceId: string,
  itemId: string,
  label: string,
): StudioChatHandoffState {
  return {
    studioChatHandoff: {
      version: 1,
      sourceId,
      itemId,
      label,
      prompt: "Help me understand this Inbox item and decide what to do next.",
    },
  };
}

interface StudioChatQuestionState {
  readonly studioChatQuestion: {
    readonly version: 1;
    readonly question: string;
  };
}

const QUESTION_LIMIT = 500;

/** A question to put in Chat's composer, for the person to send. */
export function createStudioChatQuestionState(
  question: string,
): StudioChatQuestionState {
  return { studioChatQuestion: { version: 1, question: question.trim() } };
}

export function readStudioChatQuestionState(value: unknown): string | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = Reflect.get(value, "studioChatQuestion");
  if (typeof candidate !== "object" || candidate === null) return null;
  const question = Reflect.get(candidate, "question");
  if (
    Reflect.get(candidate, "version") !== 1 ||
    typeof question !== "string" ||
    question.trim().length === 0 ||
    question.length > QUESTION_LIMIT
  ) {
    return null;
  }
  return question.trim();
}

export function readStudioChatHandoffState(
  value: unknown,
): StudioChatHandoff | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = Reflect.get(value, "studioChatHandoff");
  if (typeof candidate !== "object" || candidate === null) return null;
  const version = Reflect.get(candidate, "version");
  const sourceId = Reflect.get(candidate, "sourceId");
  const itemId = Reflect.get(candidate, "itemId");
  const label = Reflect.get(candidate, "label");
  const prompt = Reflect.get(candidate, "prompt");
  if (
    version !== 1 ||
    typeof sourceId !== "string" ||
    !/^[a-z][a-z0-9-]*$/.test(sourceId) ||
    sourceId.length > 64 ||
    typeof itemId !== "string" ||
    itemId.trim().length === 0 ||
    itemId.length > 300 ||
    typeof label !== "string" ||
    label.trim().length === 0 ||
    label.length > 160 ||
    typeof prompt !== "string" ||
    prompt.trim().length === 0 ||
    prompt.length > 10_000
  ) {
    return null;
  }
  return {
    sourceId,
    itemId,
    label,
    prompt,
  };
}
