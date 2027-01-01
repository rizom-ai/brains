/** @jsxImportSource react */
import type { ChatHistoryMessage, ChatCard } from "@brains/contracts/chat";
import { findWikiLinks } from "@brains/utils/wiki-link";
import { isRecord } from "@brains/utils/is-record";
import { useState, type ReactElement } from "react";
import { useQuery } from "@tanstack/react-query";
import { EntryActions } from "./studio-chat-document";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
import { studioEntityPath } from "../../src/studio-paths";
import { getStudioRouterBasePath } from "./studio-router";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

function CurrentEntry({
  type,
  id,
}: {
  type: string;
  id: string;
}): ReactElement {
  const api = useStudioApi();
  const entry = useQuery({
    queryKey: ["chat-entry-preview", type, id],
    queryFn: () => api.fetchEntity(type, id),
    retry: false,
    // Keep the version being edited stable when the browser regains focus.
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  if (entry.isPending)
    return <StudioStatus tone="busy">Loading entry…</StudioStatus>;
  if (!entry.data)
    return (
      <StudioStatus tone="error" onRetry={() => void entry.refetch()}>
        Entry preview unavailable.
      </StudioStatus>
    );
  const { body, displayTitle } = entry.data;
  return (
    <div className={chatClass("", chatLayout.impact)}>
      <strong>{displayTitle ?? id}</strong>
      <p className={chatClass("", chatLayout.paragraph)}>
        {body.slice(0, 1200)}
        {body.length > 1200 ? "…" : ""}
      </p>
      <EntryActions entry={entry.data} />
      <a href={studioEntityPath(getStudioRouterBasePath(), type, id)}>
        Open current entry
      </a>
    </div>
  );
}
export function EntryPreview({
  type,
  id,
}: {
  type: string;
  id: string;
}): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className={chatClass("", chatLayout.disclosure)}>
        Preview current entry
      </summary>
      {open && <CurrentEntry type={type} id={id} />}
    </details>
  );
}
export function SavedResult({
  card,
}: {
  card: Extract<ChatCard, { kind: "tool-approval" }>;
}): ReactElement | null {
  if (
    card.state !== "output-available" ||
    !["system_create", "system_update"].includes(card.toolName)
  )
    return null;
  const output = isRecord(card.output) ? card.output : {};
  const data = isRecord(output["data"]) ? output["data"] : output;
  const id = data["entityId"] ?? data["id"] ?? card.input?.["id"];
  const type = data["entityType"] ?? card.input?.["entityType"];
  return typeof id === "string" && typeof type === "string" ? (
    <EntryPreview type={type} id={id} />
  ) : null;
}

/** Separate what the person supplied from what the response actually cites. */
export function ReplyContext({
  messages,
  index,
  linked,
}: {
  messages: ChatHistoryMessage[];
  index: number;
  linked: string | undefined;
}): ReactElement | null {
  const reply = messages[index];
  if (reply?.role !== "assistant") return null;
  const prompt = messages[index - 1];
  const refs =
    prompt?.role === "user"
      ? findWikiLinks(prompt.content).map((link) => link.words ?? link.target)
      : [];
  const files =
    prompt?.role === "user"
      ? (prompt.attachments?.map((file) => file.filename) ?? [])
      : [];
  const cites =
    reply.cards?.flatMap((card) =>
      card.kind === "sources"
        ? card.sources.map((source) => source.title ?? source.source)
        : [],
    ) ?? [];
  if (
    !linked &&
    !refs.length &&
    !files.length &&
    !cites.length &&
    !reply.askedBefore
  )
    return null;
  return (
    <details className={chatClass("", chatLayout.contextNote)}>
      <summary className={chatClass("", chatLayout.disclosure)}>
        Reply context
      </summary>
      {linked && <div>Conversation started from: {linked}</div>}
      {!!refs.length && <div>Referenced in prompt: {refs.join(", ")}</div>}
      {!!files.length && <div>Sent with prompt: {files.join(", ")}</div>}
      {reply.askedBefore && <div>Answered by a published FAQ</div>}
      {!!cites.length && (
        <div>Cited in this reply: {[...new Set(cites)].join(", ")}</div>
      )}
      <div>
        {index > 1
          ? "Earlier messages in this thread may provide context. "
          : ""}
        Other conversations are not listed unless cited.
      </div>
    </details>
  );
}
