/** @jsxImportSource react */
import { useEffect, useRef, useState, type ReactElement } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@brains/app-ui-react";
import type { ChatClient } from "@brains/contracts/chat";
import { z } from "@brains/utils/zod";
import { studioPrincipalId } from "./ui-utils";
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
function Watch({
  id,
  client,
  remove,
  index,
}: {
  id: string;
  client: ChatClient;
  remove: () => void;
  index: number;
}): ReactElement {
  const [paused, setPaused] = useState(false);
  const job = useQuery({
    queryKey: ["studio", "chat", "attachment-job", client.paths.jobStatus, id],
    queryFn: () => client.getJobStatus(id),
    enabled: !paused,
    retry: false,
    refetchInterval: (q) =>
      !paused &&
      !q.state.error &&
      ["pending", "processing"].includes(q.state.data?.status ?? "")
        ? 4000
        : false,
  });
  const status = job.data?.status;
  const done = status === "completed" || status === "failed";
  return (
    <div className={chatClass("", chatLayout.actions)}>
      <span role="status">
        Task {index + 1} ·{" "}
        {paused
          ? "Tracking paused"
          : job.isError
            ? "Status unavailable"
            : (status ?? "Checking…")}
      </span>
      {!done && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            if (job.isError) void job.refetch();
            else setPaused(!paused);
          }}
        >
          {job.isError
            ? "Reconnect"
            : paused
              ? "Resume tracking"
              : "Pause tracking"}
        </Button>
      )}
      <Button type="button" variant="ghost" size="sm" onClick={remove}>
        Dismiss
      </Button>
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
  const principal = studioPrincipalId();
  const key = principal
    ? `studio.chat.jobs:${JSON.stringify([client.paths.stream, principal, session])}`
    : null;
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
        Background tasks · {ids.length}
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
