import type { RefObject } from "react";

/** Brings one turn of the thread into view and focuses it. */
export function focusTurn(
  threadScrollRef: RefObject<HTMLElement | null>,
  id: string,
): void {
  const turn = Array.from(
    threadScrollRef.current?.querySelectorAll<HTMLElement>(
      "[data-chat-turn]",
    ) ?? [],
  ).find((node) => node.dataset["chatTurn"] === id);
  if (!turn) return;
  turn.focus({ preventScroll: true });
  turn.scrollIntoView({ block: "center" });
}

/** Moves to the approval card after the one reviewed last, wrapping around. */
export function focusNextApproval(
  threadScrollRef: RefObject<HTMLElement | null>,
  lastReviewed: RefObject<HTMLElement | null>,
): void {
  const cards = Array.from(
    threadScrollRef.current?.querySelectorAll<HTMLElement>(
      ".studio-chat-approval",
    ) ?? [],
  );
  const previous = lastReviewed.current
    ? cards.indexOf(lastReviewed.current)
    : -1;
  const next = cards[previous + 1] ?? cards[0];
  if (!next) return;
  lastReviewed.current = next;
  // Focus the card, never a decision button: Enter must not approve it.
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: "start" });
}

/** Focuses the composer of the thread the scroll region sits in. */
export function focusThreadComposer(
  threadScrollRef: RefObject<HTMLElement | null>,
): void {
  threadScrollRef.current
    ?.closest(".studio-chat-thread")
    ?.querySelector<HTMLTextAreaElement>(".studio-chat-message")
    ?.focus();
}
