import { useLayoutEffect, useRef } from "react";

export interface ChatQuestionInput {
  question: string | null | undefined;
  sessionId: string | null | undefined;
  setDraft: (text: string) => void;
}

/**
 * Puts a question carried in from another page into the composer of a new
 * conversation, once. The person reads it and sends it; nothing is sent for
 * them, and an open conversation's composer is left alone.
 */
export function useChatQuestion(input: ChatQuestionInput): void {
  const { question, sessionId, setDraft } = input;
  const handledRef = useRef<string | null>(null);

  useLayoutEffect(() => {
    // An empty Ask opens the composer without replacing its draft. A normal
    // visit to Chat (no Ask ticket) opens the conversations list instead.
    if (question === null || question === undefined || sessionId) {
      handledRef.current = null;
      return;
    }
    if (handledRef.current === question) return;
    handledRef.current = question;
    setDraft(question);
  }, [question, sessionId, setDraft]);
}
