/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import type { RuntimeStudioWorkspaceData } from "@brains/sdk/internal/service-runtime";
import type { ReactElement } from "react";
import type { StudioWorkspaceQuery } from "./queries";
import { inboxStyles as s } from "./studio-workspace.styles";

/** Priority is a server filter, not a filter on just the current page. */
export function inboxFilter(
  query: StudioWorkspaceQuery,
  reset: boolean,
): StudioWorkspaceQuery {
  const next: Record<string, string | number | undefined> = {
    ...query,
    offset: 0,
  };
  delete next["selected"];
  if (reset) {
    delete next["sourceId"];
    for (const key of Object.keys(next))
      if (key.startsWith("facet.")) delete next[key];
  }
  if (reset || query["urgency"] === "high") delete next["urgency"];
  else next["urgency"] = "high";
  return next;
}

/** The phone's summary replaces just the leading Inbox counters. Leave all
 * source-owned notices, filters, actions, paging and detail blocks intact. */
export function phoneInbox(
  data: RuntimeStudioWorkspaceData,
  query: StudioWorkspaceQuery,
  change: (next: StudioWorkspaceQuery) => void,
): { data: RuntimeStudioWorkspaceData; summary: ReactElement | null } | null {
  const [stats, ...blocks] = data.view.blocks;
  if (stats?.type !== "stats" || stats.id !== "inbox-summary") return null;
  const [open, high, matching, online] = stats.items;
  if (!open || !high || !matching || !online) return null;
  const filtered = Object.keys(query).some(
    (key) =>
      (key === "sourceId" || key === "urgency" || key.startsWith("facet.")) &&
      Boolean(query[key]),
  );
  const selected = blocks.some(
    (block) => block.type === "detail" && block.open,
  );
  return {
    data: { ...data, view: { ...data.view, blocks } },
    summary: selected ? null : (
      <div {...stylex.props(s.summary)}>
        <div {...stylex.props(s.counts)} role="status">
          <strong>
            {filtered ? `${matching.value} of ` : ""}
            {open.value} open
          </strong>
          <span {...stylex.props(s.sources, online.tone === "warn" && s.warn)}>
            {online.label} · {online.value}
          </span>
        </div>
        <button
          type="button"
          {...stylex.props(s.filter)}
          aria-pressed={query["urgency"] === "high"}
          onClick={() => change(inboxFilter(query, false))}
        >
          <span {...stylex.props(s.priority)}>
            High priority · {high.value}
          </span>
        </button>
        {filtered && (
          <button
            type="button"
            {...stylex.props(s.filter)}
            aria-label="Clear inbox filters"
            onClick={() => change(inboxFilter(query, true))}
          >
            Clear
          </button>
        )}
      </div>
    ),
  };
}
