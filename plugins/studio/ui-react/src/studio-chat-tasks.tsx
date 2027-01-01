/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@brains/app-ui-react";
import type { ChatClient, ChatSession } from "@brains/contracts/chat";
import { z } from "@brains/utils/zod";
import { studioPrincipalId } from "./ui-utils";
import { useChatJob } from "./use-chat-job";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

const idsSchema = z.array(z.string().min(1).max(256)).max(12);
function load(key: string | null): string[] {
  if (!key) return [];
  try {
    return idsSchema.parse(
      JSON.parse(window.localStorage.getItem(key) ?? "[]"),
    );
  } catch {
    return [];
  }
}
function jobKey(client: ChatClient, session: string): string | null {
  const principal = studioPrincipalId();
  return principal
    ? `studio.chat.jobs:${JSON.stringify([client.paths.stream, principal, session])}`
    : null;
}

export async function taskThreads(
  client: Pick<ChatClient, "listSessions">,
  signal: AbortSignal,
  onPartial?: () => void,
): Promise<ChatSession[]> {
  const seen = new Map<string, ChatSession>();
  for (let offset = 0; ; offset += 25) {
    signal.throwIfAborted();
    let omitted = 0;
    const page = await client.listSessions(
      {
        offset,
        archived: false,
        query: "",
      },
      (count) => {
        omitted = count;
      },
    );
    signal.throwIfAborted();
    if (omitted) onPartial?.();
    const before = seen.size;
    for (const thread of page) seen.set(thread.id, thread);
    if (page.length + omitted < 25 || before === seen.size)
      return [...seen.values()];
  }
}

// Limit mounted status observers, not just the number of conversation rows.
export function taskPages(
  threads: readonly ChatSession[],
  read: (id: string) => string[],
): { thread: ChatSession; ids: string[] }[][] {
  const pages: { thread: ChatSession; ids: string[] }[][] = [];
  let used = 0;
  for (const thread of threads) {
    const ids = read(thread.id);
    if (!thread.pendingApprovals && !ids.length) continue;
    const cost = Math.max(1, ids.length);
    if (!pages.length || used + cost > 12) {
      pages.push([]);
      used = 0;
    }
    pages.at(-1)?.push({ thread, ids });
    used += cost;
  }
  return pages;
}

export function trackedJobCount(client: ChatClient, session: string): number {
  return load(jobKey(client, session)).length;
}
interface TaskCenterProps {
  client: ChatClient;
  visit: (session: string) => void;
}
export function TaskCenter(props: TaskCenterProps): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className={chatClass("", chatLayout.disclosure)}>
        Background work
      </summary>
      {open && <TaskList {...props} />}
    </details>
  );
}

// Unmount the query on collapse so an in-flight session scan stops paging.
function TaskList({ client, visit }: TaskCenterProps): ReactElement {
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: [
      "studio",
      "chat",
      "task-center",
      client.paths.stream,
      studioPrincipalId(),
    ],
    queryFn: async ({ signal }) =>
      taskPages(await taskThreads(client, signal), (id) =>
        load(jobKey(client, id)),
      ),
    retry: false,
  });
  const count = query.data?.length ?? 0;
  const current = Math.max(0, Math.min(page, count - 1));
  const groups = query.data?.[current];
  return (
    <div className={chatClass("", chatLayout.details)}>
      <small>
        Active conversations · Approvals and jobs tracked on this browser.
        Pausing tracking does not stop work.
      </small>
      {query.isFetching ? (
        <StudioStatus inline tone="busy">
          Checking conversations…
        </StudioStatus>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void query.refetch()}
        >
          Refresh jobs
        </Button>
      )}
      {count > 1 && !query.isError && (
        <div className={chatClass("", chatLayout.actions)}>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!current}
            onClick={() => setPage(current - 1)}
          >
            Previous jobs
          </Button>
          <span role="status">
            {current + 1} / {count}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={current + 1 >= count}
            onClick={() => setPage(current + 1)}
          >
            Next jobs
          </Button>
        </div>
      )}
      {query.isError ? (
        <StudioStatus tone="error">
          Could not load background work.
        </StudioStatus>
      ) : !query.isPending && !count ? (
        <StudioStatus>No tracked jobs or approvals.</StudioStatus>
      ) : (
        groups?.map(({ thread, ids }) => (
          <div key={thread.id} className={chatClass("", chatLayout.impact)}>
            <strong>{thread.title || "Untitled conversation"}</strong>
            {Boolean(thread.pendingApprovals) && (
              <span>Awaiting approval · {thread.pendingApprovals}</span>
            )}
            {ids.map((id, index) => (
              <Watch key={id} client={client} id={id} index={index} />
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => visit(thread.id)}
            >
              {thread.pendingApprovals
                ? "Review in conversation"
                : "Open conversation"}
            </Button>
          </div>
        ))
      )}
    </div>
  );
}

function Watch({
  id,
  client,
  remove,
  index,
}: {
  id: string;
  client: ChatClient;
  remove?: () => void;
  index: number;
}): ReactElement {
  const { job, paused, toggle } = useChatJob(client, id, 4000);
  const status = job.data?.status;
  const done = status === "completed" || status === "failed";
  return (
    <div className={chatClass("", chatLayout.actions)}>
      <span role="status">
        Job {index + 1} ·{" "}
        {paused
          ? "Tracking paused"
          : job.isError
            ? "Status unavailable"
            : (status ?? "Checking…")}
      </span>
      {(!done || paused || job.isError) && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            if (job.isError && !paused) void job.refetch();
            else toggle();
          }}
        >
          {paused
            ? "Resume tracking"
            : job.isError
              ? "Reconnect"
              : "Pause tracking"}
        </Button>
      )}
      {remove && (
        <Button type="button" variant="ghost" size="sm" onClick={remove}>
          Dismiss
        </Button>
      )}
    </div>
  );
}
/** Persist identifiers only. Reattach to existing jobs; never resubmit a tool call. */
export function ChatTasks({
  client,
  session,
  jobs,
}: {
  client: ChatClient;
  session: string;
  jobs: readonly string[];
}): ReactElement | null {
  const key = jobKey(client, session);
  return (
    <TrackedJobs
      key={key ?? session}
      storageKey={key}
      client={client}
      jobs={jobs}
    />
  );
}
function TrackedJobs({
  storageKey: key,
  client,
  jobs,
}: {
  storageKey: string | null;
  client: ChatClient;
  jobs: readonly string[];
}): ReactElement | null {
  const [ids, setIds] = useState(() => load(key));
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const fresh = jobs.filter((id) => !seen.current.has(id));
    if (!fresh.length) return;
    for (const id of fresh) seen.current.add(id);
    setIds((previous) => [...new Set([...previous, ...fresh])].slice(-12));
  }, [jobs]);
  useEffect(() => {
    if (!key) return;
    try {
      if (ids.length) window.localStorage.setItem(key, JSON.stringify(ids));
      else window.localStorage.removeItem(key);
    } catch {
      /* Tracking still works while this tab is open. */
    }
  }, [key, ids]);
  if (!ids.length) return null;
  return (
    <details className={chatClass("", chatLayout.contextNote)}>
      <summary className={chatClass("", chatLayout.disclosure)}>
        Background work · {ids.length}
      </summary>
      <small>Pausing or dismissing tracking does not stop the job.</small>
      {ids.map((id, index) => (
        <Watch
          key={id}
          id={id}
          client={client}
          index={index}
          remove={() =>
            setIds((current) => current.filter((item) => item !== id))
          }
        />
      ))}
    </details>
  );
}
