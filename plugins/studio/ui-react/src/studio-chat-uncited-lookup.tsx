/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import type {
  ChatHistoryMessage,
  PlaybookProgress,
} from "@brains/contracts/chat";
import type { ReactElement } from "react";
import { searchSavedEntries } from "./palette-events";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import type { InterruptedResponse } from "./chat-turn-machine";

export interface UncitedLookupInput {
  canSearchEntries: boolean | undefined;
  playbook: PlaybookProgress | undefined;
  sending: boolean;
  historyFailed: boolean;
  interrupted: InterruptedResponse | null;
  error: string | null;
  visibleMessages: ChatHistoryMessage[];
}

/**
 * The words to look up in saved entries when the latest reply cites no
 * source, or "" when there is nothing to offer.
 */
export function uncitedLookup(input: UncitedLookupInput): string {
  const {
    canSearchEntries,
    playbook,
    sending,
    historyFailed,
    interrupted,
    error,
    visibleMessages,
  } = input;
  // A missing citation is not proof that no search was made. Offer a
  // separate lookup of the person's own words, never the model's reply.
  const reply = visibleMessages.at(-1);
  const previous = visibleMessages.at(-2);
  return canSearchEntries &&
    !playbook &&
    !sending &&
    !historyFailed &&
    !interrupted &&
    !error &&
    reply?.role === "assistant" &&
    reply.content.trim() &&
    !reply.cards?.length &&
    !reply.askedBefore &&
    !reply.attachments?.length &&
    previous?.role === "user" &&
    !previous.attachments?.length
    ? previous.content.trim()
    : "";
}

/** Offers that lookup under the reply, when the words are a usable query. */
export function UncitedLookup(props: { lookup: string }): ReactElement | null {
  const { lookup } = props;
  return lookup.length >= 2 && lookup.length <= 12_000 ? (
    <div className={chatClass("", chatLayout.actions)}>
      <span className={chatClass("", chatLayout.kicker)}>No sources cited</span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => searchSavedEntries(lookup)}
      >
        Search saved entries
      </Button>
    </div>
  ) : null;
}
