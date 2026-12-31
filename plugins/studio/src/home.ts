import {
  HOME_ATTENTION_LIMIT,
  type StudioHome,
  type StudioHomeAttention,
} from "./home-contract";
import type {
  BrainFacts,
  LoadedContribution,
  OverviewActivity,
} from "./overview-workspace";
import type { StudioWorkspaceAttention } from "@brains/sdk/internal/service-runtime";
import { waitingContributions } from "./waiting-contributions";

/*
 * Home answers three questions in order: what needs me, what was I in the
 * middle of, and what went out. Each "needs you" item carries the verb that
 * clears it, and nothing healthy is listed.
 */

/** Where Home's links lead, as Studio paths. */
export interface StudioHomePaths {
  workspace(id: string, query?: Readonly<Record<string, string>>): string;
  /** The page a plugin's widget belongs to, when the person may open one. */
  pluginPage(pluginId: string): string | undefined;
  history: string;
}

export interface StudioHomeInput {
  now: Date;
  /** What each workspace says needs the person. */
  workspaceAttention: readonly StudioWorkspaceAttention[];
  /** Plugins whose workspaces say for themselves; their widgets stay out. */
  pluginsWithAttention: ReadonlySet<string>;
  /** Dashboard widgets that count what waits, from plugins without their own say. */
  contributions: readonly LoadedContribution[];
  failedJobs: readonly OverviewActivity[];
  drafts: StudioHome["drafts"];
  published: StudioHome["published"];
  facts: BrainFacts;
  paths: StudioHomePaths;
}

const severityRank: Record<StudioHomeAttention["severity"], number> = {
  error: 0,
  warn: 1,
  info: 2,
};

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** A widget that counts what waits, as one item: its warnings, and its page. */
function contributionItem(
  loaded: LoadedContribution,
  paths: StudioHomePaths,
): StudioHomeAttention {
  const { contribution } = loaded;
  const warnings = loaded.digest
    .filter((line) => line.tone === "warn")
    .map((line) => `${line.label}: ${line.value}`)
    .join(" · ");
  const launch = loaded.data?.view.blocks
    .flatMap((block) => (block.type === "links" ? block.items : []))
    .find((item) => item.target.kind === "launch");
  const href = paths.pluginPage(contribution.pluginId);
  return {
    id: `${contribution.pluginId}:${contribution.id}`,
    title: contribution.title,
    detail: loaded.failed
      ? "This source is unavailable right now."
      : warnings ||
        `${plural(loaded.attention, "item needs", "items need")} attention.`,
    severity: loaded.failed ? "error" : "warn",
    source: contribution.title,
    ...(href
      ? {
          action: {
            label: launch?.label ?? `Open ${contribution.title.toLowerCase()}`,
            href,
          },
        }
      : {}),
  };
}

/** The brain's health in one line: worst first, nothing when there is nothing. */
function statusLine(facts: BrainFacts, history: string): StudioHome["status"] {
  const link = { label: "Activity", href: history };
  if (facts.degraded)
    return {
      tone: "error",
      text: [
        "Brain degraded.",
        facts.backupProblem && `${facts.backupProblem}.`,
      ]
        .filter(Boolean)
        .join(" "),
      history: link,
    };
  if (facts.runtime !== "operational")
    return { tone: "warn", text: "Brain unavailable.", history: link };
  const parts = [
    "Brain running.",
    ...(facts.backupProblem ? [`${facts.backupProblem}.`] : []),
    ...(facts.failedJobs > 0
      ? [`${plural(facts.failedJobs, "job", "jobs")} failed.`]
      : []),
    ...(facts.activeJobs > 0
      ? [`${plural(facts.activeJobs, "job", "jobs")} in progress.`]
      : []),
  ];
  return {
    tone: facts.failedJobs > 0 || facts.backupProblem ? "warn" : "good",
    text: parts.join(" "),
    history: link,
  };
}

/** The plugin a job type names (`site-builder:site-build`), if it names one. */
function jobPlugin(source: string | undefined): string | undefined {
  if (!source?.includes(":")) return undefined;
  // An empty prefix finds no page, so it falls back to History too.
  return source.split(":")[0];
}

/**
 * Where a failed job is dealt with: its plugin's page, which shows what
 * failed and runs it again, else History, which only says that it did.
 */
function jobAction(
  source: string | undefined,
  paths: StudioHomePaths,
): StudioHomeAttention["action"] {
  const plugin = jobPlugin(source);
  const page = plugin ? paths.pluginPage(plugin) : undefined;
  return page
    ? { label: "See what failed", href: page }
    : { label: "See history", href: paths.history };
}

/**
 * As many as Home lists, the most severe first. When there are more, the
 * last line says how many, and leads to History.
 */
function listed(
  needsYou: readonly StudioHomeAttention[],
  history: string,
): StudioHomeAttention[] {
  const shown = needsYou.slice(0, HOME_ATTENTION_LIMIT - 1);
  const [next, ...others] = needsYou.slice(shown.length);
  if (!next) return shown;
  if (others.length === 0) return [...shown, next];
  return [
    ...shown,
    {
      id: "home:more",
      title: `${others.length + 1} more need you`,
      severity: next.severity,
      source: "Home",
      action: { label: "See history", href: history },
    },
  ];
}

export function composeStudioHome(input: StudioHomeInput): StudioHome {
  const fromWorkspaces = input.workspaceAttention.flatMap((workspace) =>
    workspace.items.map((item): StudioHomeAttention => ({
      id: `${workspace.workspaceId}:${item.id}`,
      title: item.title,
      ...(item.detail ? { detail: item.detail } : {}),
      severity: item.severity,
      source: workspace.label,
      action: {
        label: item.action.label,
        href: input.paths.workspace(workspace.workspaceId, item.action.query),
      },
    })),
  );
  const fromWidgets = waitingContributions(input).map((loaded) =>
    contributionItem(loaded, input.paths),
  );
  const fromJobs = input.failedJobs.map((job): StudioHomeAttention => ({
    id: `job:${job.id}`,
    title: job.title,
    ...(job.description ? { detail: job.description } : {}),
    severity: "error",
    source: "Jobs",
    action: jobAction(job.source, input.paths),
  }));
  // Failures first; within a severity, jobs, then workspaces in priority order.
  const needsYou = [...fromJobs, ...fromWorkspaces, ...fromWidgets].sort(
    (left, right) => severityRank[left.severity] - severityRank[right.severity],
  );
  return {
    now: input.now.toISOString(),
    needsYou: listed(needsYou, input.paths.history),
    needsYouCount: needsYou.length,
    drafts: input.drafts,
    published: input.published,
    status: statusLine(input.facts, input.paths.history),
  };
}
