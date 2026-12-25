/** @jsxImportSource react */
import { useEffect, useState, type ReactElement } from "react";
import type { ChatActivityEvent } from "./chat-workspace-model";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

const statusLabels = {
  "tool-running": "Running",
  "tool-completed": "Completed",
  "tool-awaiting-approval": "Needs approval",
  "tool-failed": "Failed",
  pending: "Queued",
  processing: "In progress",
  completed: "Completed",
  failed: "Failed",
};

// Streams include a generated label; saved turns only have the tool name.
// Describe the activity, not an outcome (a progress check can find work still open).
const activities = new Map([
  ["playbook_manage", { name: "Progress check", running: "Checking progress" }],
  ["unified-inbox_list", { name: "Inbox items", running: "Reading the Inbox" }],
  [
    "action-board_list",
    { name: "Board cards", running: "Checking Board cards" },
  ],
  [
    "opportunity-agenda_list",
    { name: "Opportunities", running: "Checking opportunities" },
  ],
  ["comments_list", { name: "Comments", running: "Reading comments" }],
  ["system_get", { name: "Entry lookup", running: "Reading an entry" }],
]);

function activityName(event: ChatActivityEvent): string {
  if (event.type === "data-status") {
    const activity = activities.get(event.data.toolName);
    if (activity) return activity.name;
  }
  const { label } = event.data;
  if (typeof label === "string" && label.trim()) return label.trim();
  return event.type === "data-status"
    ? event.data.toolName.replace(/^system_/, "").replace(/[_-]/g, " ")
    : event.data.operationType.replaceAll("_", " ");
}

function describe(event: ChatActivityEvent): string {
  const state = statusLabels[event.data.status];
  if (event.type === "data-status") return `${state} · ${activityName(event)}`;
  const { message, progress, operationTarget } = event.data;
  const task = message ?? operationTarget ?? activityName(event);
  return `${state} · ${task}${progress ? ` · ${progress.current} of ${progress.total}` : ""}`;
}

function activitySummary(events: readonly ChatActivityEvent[]): string {
  const names = [...new Set(events.map(activityName))];
  const tools = names.slice(0, 2).join(", ");
  return `${tools}${names.length > 2 ? ` +${names.length - 2}` : ""} · ${events.length} ${events.length === 1 ? "update" : "updates"}`;
}

export function ChatRunStatus({
  events,
  writing,
}: {
  writing: boolean;
  events: readonly ChatActivityEvent[];
}): ReactElement {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return (): void => window.clearInterval(timer);
  }, []);
  const last = events.at(-1);
  const running =
    last?.type === "data-status"
      ? activities.get(last.data.toolName)?.running
      : undefined;
  const progress =
    last?.type === "data-progress" && last.data.status === "processing"
      ? last.data.progress
      : undefined;
  return (
    <div
      className={chatClass("studio-chat-stream-status", chatLayout.runStatus)}
    >
      <progress
        className={chatClass("", chatLayout.runBar)}
        aria-label="Response progress"
        max={100}
        value={progress?.percentage}
      />
      <span>
        {last?.data.status === "tool-running" ||
        last?.data.status === "processing"
          ? (running ?? `Working on ${activityName(last)}`)
          : writing
            ? "Writing reply…"
            : last
              ? "Preparing reply…"
              : seconds < 2
                ? "Responding…"
                : "Waiting for a response…"}{" "}
        ·{" "}
        {seconds < 60
          ? `${seconds}s`
          : `${Math.floor(seconds / 60)}m ${seconds % 60}s`}
      </span>
      {seconds >= 10 && (
        <span>
          Stop ends this response. It won’t undo actions or cancel background
          jobs.
        </span>
      )}
    </div>
  );
}

export function ChatActivity({
  events,
  live,
}: {
  events: readonly ChatActivityEvent[];
  live: boolean;
}): ReactElement | null {
  const [showDetails, setShowDetails] = useState(false);
  const last = events.at(-1);
  if (!last) return null;
  const failed = events.some(
    ({ data }) => data.status === "tool-failed" || data.status === "failed",
  );
  return (
    <details className={chatClass("studio-chat-progress", chatLayout.activity)}>
      <summary className={chatClass("", chatLayout.disclosure)}>
        <span
          role="status"
          className={chatClass("", failed && chatLayout.error)}
        >
          {live
            ? describe(last)
            : `Activity: ${activitySummary(events)}${failed ? " · Includes failures" : ""}`}
        </span>
      </summary>
      <ol className={chatClass("", chatLayout.timeline)}>
        {events.map((event, index) => (
          <li key={index}>
            {describe(event)}
            {event.type === "data-status" && event.data.error && (
              <div className={chatClass("", chatLayout.error)}>
                {event.data.error}
              </div>
            )}
          </li>
        ))}
      </ol>
      <details onToggle={(event) => setShowDetails(event.currentTarget.open)}>
        <summary className={chatClass("", chatLayout.disclosure)}>
          Tool details
        </summary>
        {showDetails && (
          <pre className={chatClass("", chatLayout.source)}>
            {JSON.stringify(
              events.map((event) => event.data),
              null,
              2,
            )}
          </pre>
        )}
      </details>
    </details>
  );
}
