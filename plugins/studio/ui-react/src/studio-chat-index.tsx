/** @jsxImportSource react */
import { useState, type ReactElement } from "react";
import type { ChatHistoryMessage } from "@brains/contracts/chat";
import { Button } from "@brains/app-ui-react";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

function excerpt(text: string, query: string): string {
  const at = query ? text.toLowerCase().indexOf(query) : 0;
  const start = Math.max(0, at - 45);
  const part = text
    .slice(start, start + 180)
    .replace(/\s+/g, " ")
    .trim();
  return `${start ? "…" : ""}${part}${start + 180 < text.length ? "…" : ""}`;
}

/** Extractive only: the recap quotes visible messages, never hidden tool data. */
export function ConversationIndex({
  messages,
  bookmarks,
  jump,
}: {
  messages: ChatHistoryMessage[];
  bookmarks: readonly string[];
  jump: (id: string) => void;
}): ReactElement | null {
  const [search, setSearch] = useState("");
  const [saved, setSaved] = useState(false);
  if (!messages.length) return null;
  const needle = search.trim().toLowerCase();
  const first = messages.find(
    (message) => message.role === "user" && message.content.trim(),
  );
  const recent = [...messages]
    .reverse()
    .find((message) => message.role === "assistant" && message.content.trim());
  const matches = messages.filter(
    (message) =>
      (!saved || bookmarks.includes(message.id)) &&
      message.content.toLowerCase().includes(needle),
  );
  const receipts = messages
    .flatMap((message) => message.cards ?? [])
    .filter(
      (card) =>
        card.kind === "tool-approval" && card.state === "output-available",
    );
  return (
    <details>
      <summary className={chatClass("", chatLayout.disclosure)}>
        Summary &amp; find messages
        {bookmarks.length > 0 ? ` · ${bookmarks.length} bookmarked` : ""}
      </summary>
      <div className={chatClass("", chatLayout.impact)}>
        {first && (
          <div>
            <strong>Started with</strong> · {excerpt(first.content, "")}
          </div>
        )}
        {recent && (
          <div>
            <strong>Latest reply</strong> · {excerpt(recent.content, "")}
          </div>
        )}
        <small>
          {messages.length} messages in view · {receipts.length} completed
          actions
        </small>
        <input
          type="search"
          aria-label="Find in conversation"
          placeholder="Find in conversation"
          className={chatClass("", chatLayout.findField)}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <label className={chatClass("", chatLayout.pick)}>
          <input
            type="checkbox"
            checked={saved}
            onChange={(event) => setSaved(event.target.checked)}
          />
          Bookmarks only
        </label>
        <span role="status">
          {matches.length} {matches.length === 1 ? "message" : "messages"}
        </span>
        <div className={chatClass("", chatLayout.batchList)}>
          {matches.map((message) => (
            <div key={message.id}>
              <strong>{message.role === "user" ? "You" : "Your brain"}</strong>{" "}
              · {excerpt(message.content, needle) || "Attachment or action"}{" "}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => jump(message.id)}
              >
                Go to message
              </Button>
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}
