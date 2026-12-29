/** @jsxImportSource react */
import { Button, Input, NativeSelect, useAppFetch } from "@brains/app-ui-react";
import { createChatClient, type ChatSession } from "@brains/contracts/chat";
import {
  STUDIO_PROJECT_SOURCE,
  studioEntryContextItemId,
} from "@brains/contracts/studio-entry-context";
import { wikiLinkMarkdown } from "@brains/utils/wiki-link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import type { CollectionMembersPage } from "./api";
import { conversationEntry } from "./chat-conversations";
import { studioChatKeys } from "./studio-chat-contracts";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import { taskThreads, trackedJobCount } from "./studio-chat-tasks";
import { collectionMemberStyles as styles } from "./studio-collection-members.styles";
import { editorClassName as css } from "./studio-editor.styles";
import { getStudioRouterBasePath } from "./studio-router";
import { useChatMarks } from "./use-chat-marks";
import { entityTitle, studioPrincipalId } from "./ui-utils";

export interface ProjectInput {
  apiPath: string | undefined;
  title: string;
  draftStore: StudioChatDraftStore;
  visit: (id: string) => void;
}
type ProjectProps = ProjectInput & {
  entityType: string;
  entityId: string;
  page: Pick<CollectionMembersPage, "entities" | "count">;
  selected: string[];
  select: (items: string[]) => void;
  goal: string;
  setGoal: (goal: string) => void;
};

export function projectThreads(
  threads: ChatSession[],
  project: string,
  links: Set<string>,
  pins: readonly string[],
): ChatSession[] {
  return threads
    .filter((thread) => {
      if (thread.archived) return false;
      if (links.has(thread.id)) return true;
      const entry = conversationEntry(thread);
      return (
        !!entry &&
        thread.contextHandoff?.sourceId === STUDIO_PROJECT_SOURCE &&
        studioEntryContextItemId(entry.entityType, entry.entityId) === project
      );
    })
    .sort(
      (a, b) =>
        Number(pins.includes(b.id)) - Number(pins.includes(a.id)) ||
        Number(!!b.pendingApprovals) - Number(!!a.pendingApprovals),
    );
}

export default function Project({
  apiPath,
  title,
  draftStore,
  visit,
  entityType,
  entityId,
  page,
  selected,
  select,
  goal,
  setGoal,
}: ProjectProps): ReactElement {
  const appFetch = useAppFetch();
  const cache = useQueryClient();
  const client = useMemo(
    () => createChatClient({ apiPath, fetch: appFetch }),
    [apiPath, appFetch],
  );
  const marks = useChatMarks(getStudioRouterBasePath(), client.syncChat);
  const principal = studioPrincipalId();
  const key = studioEntryContextItemId(entityType, entityId);
  const [review, setReview] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const attempt = useRef<string | null>(null);
  useEffect(
    () => (): void => {
      attempt.current = null;
    },
    [],
  );
  const query = useQuery({
    queryKey: ["studio", "project-threads", apiPath, principal],
    queryFn: async ({ signal }) => {
      let partial = false;
      const threads = await taskThreads(client, signal, () => {
        partial = true;
      });
      return { threads, partial };
    },
    retry: false,
    refetchOnMount: "always",
  });
  const members = page.entities.map((entity) => ({
    key: studioEntryContextItemId(entity.entityType, entity.id),
    entity,
    label: entityTitle(entity),
  }));
  const links = useQuery({
    queryKey: ["studio", "project-links", principal, apiPath],
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      if (!principal) throw new Error("Sign in to see project links");
      return (
        (await client.syncChat({ expectedUserId: principal })).projectLinks ??
        []
      );
    },
  });
  const linked = new Set(
    (links.isError ? [] : (links.data ?? []))
      .filter(([id]) => id === entityId)
      .map(([, id]) => id),
  );
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState(false);
  const changeLink = async (
    conversationId: string,
    attach: boolean,
  ): Promise<void> => {
    if (linking || !principal || principal !== studioPrincipalId()) return;
    setLinking(true);
    setLinkError(false);
    try {
      await client.syncChat({
        expectedUserId: principal,
        projectLink: { projectId: entityId, conversationId, linked: attach },
      });
      await links.refetch();
    } catch {
      setLinkError(true);
    } finally {
      setLinking(false);
    }
  };
  const threads = projectThreads(
    query.isError ? [] : (query.data?.threads ?? []),
    key,
    linked,
    marks.pins,
  );
  const references = members
    .filter((member) => selected.includes(member.key))
    .slice(0, 12)
    .map(({ entity, label }) =>
      wikiLinkMarkdown({
        type: entity.entityType,
        id: entity.id,
        words: label,
      }),
    );
  const prompt = [
    goal.trim(),
    references.length
      ? `Use these project references:\n${references.join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const savedIds = marks.bookmarks
    .filter(([id]) => id === review)
    .map(([, id]) => id);
  const reviewed = threads.find(
    (thread) => thread.id === review && savedIds.length,
  );
  const excerpts = useQuery({
    queryKey: [
      "studio",
      "project-bookmarks",
      apiPath,
      principal,
      review,
      savedIds,
    ],
    enabled: !!reviewed,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      if (!reviewed) return [];
      const { messages } = await client.getThread(reviewed.id);
      return messages
        .filter((message) => savedIds.includes(message.id))
        .map((message) => ({
          id: message.id,
          role: message.role,
          text:
            message.content.length > 300
              ? `${message.content.slice(0, 300)}…`
              : message.content,
        }));
    },
  });
  const start = async (): Promise<void> => {
    if (opening || principal !== studioPrincipalId()) return;
    const token = attempt.current ?? crypto.randomUUID();
    attempt.current = token;
    setOpening(true);
    setFailed(false);
    let conversationId: string;
    try {
      ({ conversationId } = await client.openContextSession({
        version: 1,
        sourceId: STUDIO_PROJECT_SOURCE,
        itemId: `${token}:${key}`,
        titleSeed: (title.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim() || "Project")
          .slice(0, 150)
          .replace(/[\uD800-\uDBFF]$/, ""),
      }));
    } catch {
      // Keep the same handoff on retry in case creation succeeded but its response was lost.
      if (attempt.current === token) setFailed(true);
      return;
    } finally {
      if (attempt.current === token && studioPrincipalId() === principal)
        setOpening(false);
    }
    if (attempt.current !== token || principal !== studioPrincipalId()) return;
    attempt.current = null;
    if (prompt)
      draftStore.offerQuestion(
        studioChatDraftKey(apiPath, conversationId),
        prompt,
      );
    void cache.invalidateQueries({ queryKey: studioChatKeys.sessions });
    select([]);
    setGoal("");
    void query.refetch();
    visit(conversationId);
  };
  return (
    <section aria-label="Project workspace" className={css("", styles.stack)}>
      <span className={css("", styles.count)}>
        New chats use the saved brief. Resources are only included when you
        select them. Linking an existing chat keeps its original context and
        does not share it.
      </span>
      <div className={css("", styles.row)}>
        <strong>Conversations · {threads.length}</strong>
        <Button
          type="button"
          onClick={() => void start()}
          disabled={opening || key.length > 263 || prompt.length > 30000}
        >
          {opening ? "Opening…" : "New project chat"}
        </Button>
      </div>
      {key.length > 263 || prompt.length > 30000 ? (
        <span role="alert">
          The project address or reference list is too long for Chat.
        </span>
      ) : null}
      {failed && (
        <span role="alert">
          Could not open project chat. Check access and retry.
        </span>
      )}
      <label className={css("", styles.stack)}>
        Instructions for the next draft
        <Input
          value={goal}
          maxLength={1000}
          disabled={opening}
          onChange={(event) => setGoal(event.target.value)}
          placeholder="What should this conversation accomplish?"
        />
      </label>
      <span className={css("", styles.count)}>
        New project chat copies these instructions and selected links into a
        draft that syncs before sending.
      </span>
      {!!members.length && (
        <details>
          <summary className={css("", styles.summary)}>
            References for the next draft · {references.length}
          </summary>
          <span className={css("", styles.count)}>
            Choose up to 12. Review the links in Chat before sending.
          </span>
          {members.map((member) => (
            <label key={member.key} className={css("", styles.choice)}>
              <input
                type="checkbox"
                checked={selected.includes(member.key)}
                disabled={
                  opening ||
                  (!selected.includes(member.key) && references.length >= 12)
                }
                onChange={(event) =>
                  select(
                    event.target.checked
                      ? [
                          ...selected.filter((id) =>
                            members.some((m) => m.key === id),
                          ),
                          member.key,
                        ]
                      : selected.filter((id) => id !== member.key),
                  )
                }
              />
              {member.label}
            </label>
          ))}
        </details>
      )}
      {members.length < page.count && (
        <span>
          Select references from the current page. Changing pages clears the
          selection.
        </span>
      )}
      {query.isPending && <span role="status">Finding conversations…</span>}
      {(query.isError || query.data?.partial) && (
        <div role="status">
          Some conversations may be missing.{" "}
          <Button
            type="button"
            variant="ghost"
            onClick={() => void query.refetch()}
          >
            Retry
          </Button>
        </div>
      )}
      {query.isSuccess && !threads.length && (
        <span>No active conversations linked yet.</span>
      )}
      {links.isError || linkError ? (
        <span role="alert">
          Links unavailable.{" "}
          <Button
            onClick={() => {
              setLinkError(false);
              void links.refetch();
            }}
          >
            Retry
          </Button>
        </span>
      ) : null}
      {!query.isError && links.isSuccess && (
        <label>
          Link an existing chat
          <NativeSelect
            value=""
            disabled={linking}
            onChange={(e) => {
              if (e.target.value) void changeLink(e.target.value, true);
            }}
          >
            <option value="">Choose a conversation</option>
            {(query.data?.threads ?? [])
              .filter((t) => !t.archived && !threads.includes(t))
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
          </NativeSelect>
        </label>
      )}
      {threads.map((thread) => {
        const pinned = marks.pins.includes(thread.id);
        const saved = marks.bookmarks.filter(([id]) => id === thread.id).length;
        const jobs = trackedJobCount(client, thread.id);
        return (
          <div key={thread.id} className={css("", styles.row)}>
            {linked.has(thread.id) && (
              <Button
                type="button"
                variant="ghost"
                disabled={linking}
                aria-label={`Unlink ${thread.title}`}
                onClick={() => void changeLink(thread.id, false)}
              >
                Unlink
              </Button>
            )}
            <div className={css("", styles.stack)}>
              <Button
                type="button"
                variant="ghost"
                onClick={() => visit(thread.id)}
              >
                {thread.title}
              </Button>
              <span className={css("", styles.count)}>
                {[
                  conversationEntry(thread)?.title,
                  thread.pendingApprovals
                    ? `Awaiting approval: ${thread.pendingApprovals}`
                    : "",
                  jobs ? `Tracked jobs here: ${jobs}` : "",
                  thread.lastActiveAt.slice(0, 10),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              {saved > 0 && (
                <Button
                  variant="ghost"
                  type="button"
                  aria-expanded={review === thread.id}
                  onClick={() =>
                    setReview(review === thread.id ? null : thread.id)
                  }
                >
                  Bookmarks · {saved}
                </Button>
              )}
              {reviewed === thread && (
                <div className={css("", styles.stack)}>
                  {excerpts.isError ? (
                    <span role="alert">
                      Could not read bookmarks. Open the conversation to retry.
                    </span>
                  ) : excerpts.isFetching ? (
                    <span role="status">Reading bookmarks…</span>
                  ) : (
                    <>
                      {excerpts.data?.map((message) => (
                        <div key={message.id}>
                          <strong>
                            {message.role === "user" ? "You" : "Your brain"}{" "}
                            ·{" "}
                          </strong>
                          {message.text || "Attachment or action"}
                        </div>
                      ))}
                      {(excerpts.data?.length ?? 0) < saved && (
                        <span>
                          Some bookmarks are outside the available history.
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
            <Button
              variant="ghost"
              type="button"
              aria-label={`${pinned ? "Unpin" : "Pin"} ${thread.title}`}
              onClick={() => marks.togglePin(thread.id)}
            >
              {pinned ? "Unpin" : "Pin"}
            </Button>
          </div>
        );
      })}
    </section>
  );
}
