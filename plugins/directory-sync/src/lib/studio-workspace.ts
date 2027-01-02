import type { DirectorySyncContext, DirectorySyncCore } from "./sync-context";
import {
  defineStudioWorkspace,
  workspaceActionOf,
  type OperatorRegionBlock,
  type OperatorViewBlock,
} from "@brains/sdk/services";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import { basename } from "path";
import type {
  DirectorySyncConfig,
  GitSyncStatus,
  IDirectorySync,
  IGitSync,
} from "../types";
import {
  activeDirectorySyncRunSchema,
  recentDirectorySyncRunSchema,
  type ActiveDirectorySyncRun,
  type DirectorySyncOperationStatusService,
} from "./directory-sync-operation-status";
import {
  failingSyncText,
  syncFailuresSchema,
  type FailingSyncKind,
} from "./sync-failures";
import {
  directorySyncIssueSchema,
  sanitizeMessage,
  type DirectorySyncIssue,
} from "./sync-issues";
import { leftOutFiles } from "./left-out-files";
import { runSync, syncAction } from "./sync-operations";
import { notConnectedReason } from "./git-connect-refusal";
import { notSyncingSchema, type NotSyncing } from "../types/results";
import { splitGitRemoteCredential } from "./git-options";

export interface DirectorySyncWorkspaceAction {
  type: "sync";
}

const directorySyncWorkspaceSnapshotSchema: z.ZodObject<{
  health: z.ZodEnum<{
    healthy: "healthy";
    active: "active";
    "not-connected": "not-connected";
    paused: "paused";
    attention: "attention";
  }>;
  directory: z.ZodObject<{
    displayPath: z.ZodString;
    exists: z.ZodBoolean;
    watching: z.ZodBoolean;
    totalFiles: z.ZodNumber;
    byEntityType: z.ZodRecord<z.ZodString, z.ZodNumber>;
    lastSettledAt: z.ZodOptional<z.ZodString>;
  }>;
  git: z.ZodNullable<
    z.ZodObject<{
      branch: z.ZodString;
      remoteLabel: z.ZodOptional<z.ZodString>;
      connected: z.ZodBoolean;
      notSyncing: z.ZodOptional<typeof notSyncingSchema>;
      moving: z.ZodOptional<typeof notSyncingSchema>;
      hasChanges: z.ZodBoolean;
      ahead: z.ZodNumber;
      behind: z.ZodNumber;
      lastCommit: z.ZodOptional<z.ZodString>;
      changedFiles: z.ZodArray<
        z.ZodObject<{ path: z.ZodString; status: z.ZodString }>
      >;
      changedFilesTruncated: z.ZodBoolean;
      leftOut: z.ZodArray<z.ZodString>;
      settingsNotUsed: z.ZodArray<z.ZodString>;
    }>
  >;
  automation: z.ZodObject<{
    autoSync: z.ZodBoolean;
    watchIntervalMs: z.ZodNumber;
    remoteIntervalMinutes: z.ZodOptional<z.ZodNumber>;
    commitDebounceMs: z.ZodOptional<z.ZodNumber>;
    deleteOnFileRemoval: z.ZodBoolean;
  }>;
  activeRun: z.ZodOptional<typeof activeDirectorySyncRunSchema>;
  recentRuns: z.ZodArray<typeof recentDirectorySyncRunSchema>;
  issues: z.ZodArray<typeof directorySyncIssueSchema>;
  failures: z.ZodOptional<typeof syncFailuresSchema>;
}> = z.object({
  health: z.enum(["healthy", "active", "not-connected", "paused", "attention"]),
  directory: z.object({
    displayPath: z.string().min(1),
    exists: z.boolean(),
    watching: z.boolean(),
    totalFiles: z.number().int().nonnegative(),
    byEntityType: z.record(z.string(), z.number().int().nonnegative()),
    lastSettledAt: z.string().datetime().optional(),
  }),
  git: z
    .object({
      branch: z.string().min(1),
      remoteLabel: z.string().min(1).optional(),
      /** False until the checkout has reached its repository once. */
      connected: z.boolean(),
      /** Why a repository connected in Studio is not synced now. */
      notSyncing: notSyncingSchema.optional(),
      /** Why it is not with the repository its owner moves it to yet. */
      moving: notSyncingSchema.optional(),
      hasChanges: z.boolean(),
      ahead: z.number().int().nonnegative(),
      behind: z.number().int().nonnegative(),
      lastCommit: z.string().min(1).optional(),
      changedFiles: z.array(
        z.object({ path: z.string().min(1), status: z.string().min(1) }),
      ),
      changedFilesTruncated: z.boolean(),
      /** The entries' files an ignore rule keeps out of every commit. */
      leftOut: z.array(z.string().min(1)),
      /** What the computer sets for this repository and sync does not use. */
      settingsNotUsed: z.array(z.string().min(1)),
    })
    .nullable(),
  automation: z.object({
    autoSync: z.boolean(),
    watchIntervalMs: z.number().int().nonnegative(),
    remoteIntervalMinutes: z.number().nonnegative().optional(),
    commitDebounceMs: z.number().int().nonnegative().optional(),
    deleteOnFileRemoval: z.boolean(),
  }),
  activeRun: activeDirectorySyncRunSchema.optional(),
  recentRuns: z.array(recentDirectorySyncRunSchema),
  issues: z.array(directorySyncIssueSchema),
  failures: syncFailuresSchema.optional(),
});

export type DirectorySyncWorkspaceSnapshot = z.output<
  typeof directorySyncWorkspaceSnapshotSchema
>;

// Offered in ⌘K, from any page.
const syncNowAction = workspaceActionOf(syncAction, {
  label: "Sync now",
  palette: true,
});

const workingTreeStatusLabels: ReadonlyMap<string, string> = new Map([
  ["M", "Modified"],
  ["A", "Added"],
  ["D", "Deleted"],
  ["R", "Renamed"],
  ["C", "Copied"],
  ["U", "Unmerged"],
  ["??", "New file"],
]);

const NOT_SYNCING_TITLES: Record<NotSyncing["state"], string> = {
  pending: "Repository not connected yet",
  paused: "Repository sync paused",
  attention: "Repository sync paused",
  failed: "Repository sync failed",
};

/** A changed file's state in words: Git's two-letter code read by its first
 * letter that says something, "AM" as Added. */
function changeLabel(status: string): string {
  const exact = workingTreeStatusLabels.get(status);
  if (exact !== undefined) return exact;
  const code = status.replace(/\s/g, "");
  if (/^[MADRCU]{1,2}$/.test(code)) {
    const label = workingTreeStatusLabels.get(code.charAt(0));
    if (label) return label;
  }
  return `Changed (${status})`;
}

const HEALTH_WORDS: Record<DirectorySyncWorkspaceSnapshot["health"], string> = {
  healthy: "In order",
  active: "Syncing",
  "not-connected": "Not connected yet",
  paused: "Paused",
  attention: "Needs attention",
};

/** A pause is someone's choice, and says so without a warning. */
const HEALTH_TONES: Record<
  DirectorySyncWorkspaceSnapshot["health"],
  "good" | "neutral" | "warn"
> = {
  healthy: "good",
  active: "neutral",
  "not-connected": "warn",
  paused: "neutral",
  attention: "warn",
};

/** How many left out files the page names before it only counts them. */
const MAX_LEFT_OUT_NAMED = 20;

/** The files only this server holds, because of a rule somebody wrote. */
function leftOutNotice(
  git: DirectorySyncWorkspaceSnapshot["git"],
): Extract<OperatorViewBlock, { type: "notice" }>[] {
  const files = git?.leftOut ?? [];
  if (files.length === 0) return [];
  const count = files.length === 1 ? "1 file is" : `${files.length} files are`;
  const [place, result] = git?.remoteLabel
    ? ["the repository", "only this server has it"]
    : ["the history", "no earlier version of it is kept"];
  return [
    {
      type: "notice",
      id: "sync-left-out",
      title: `${count} left out of ${place}`,
      text: `A rule in .gitignore matches what is listed here, so ${result}. To include it, change the rule.`,
      tone: "warn",
      details: [
        ...files.slice(0, MAX_LEFT_OUT_NAMED).map(normalizeGitPath),
        ...(files.length > MAX_LEFT_OUT_NAMED
          ? [`${files.length - MAX_LEFT_OUT_NAMED} more`]
          : []),
      ],
    },
  ];
}

/** Why a repository only this computer's settings reach can't be reached. */
function settingsNotice({
  git,
  directory,
}: DirectorySyncWorkspaceSnapshot): Extract<
  OperatorViewBlock,
  { type: "notice" }
>[] {
  const names = git?.settingsNotUsed ?? [];
  if (names.length === 0) return [];
  const count =
    names.length === 1 ? "a Git setting" : `${names.length} Git settings`;
  return [
    {
      type: "notice",
      id: "sync-settings-not-used",
      title: `Sync does not use ${count} of this computer`,
      text: `If this repository can't be reached, or its files are incomplete, set what it needs for the content folder alone: git config --file ${directory.displayPath}/.git/config <name> <value>. Then sync again.`,
      tone: "warn",
      details: names,
    },
  ];
}

function activeProgress(
  run: ActiveDirectorySyncRun,
): Extract<OperatorViewBlock, { type: "progress" }> {
  const total = run.imported + run.skipped + run.failed + run.quarantined;
  return {
    type: "progress",
    id: "active-sync",
    label: "Directory sync",
    state: run.state,
    detail: `${total} files handled · ${run.exported} exported`,
    startedAt: run.startedAt,
    updatedAt: run.lastProgressAt,
    tone: run.failed > 0 || run.quarantined > 0 ? "warn" : "neutral",
  };
}

const directorySyncWorkspace = defineStudioWorkspace({
  id: "sync",
  label: "Sync",
  description: "Whether your files and this brain hold the same.",
  keywords: ["Content sync", "Git sync", "Repository status"],
  permission: "admin",
  section: "settings",
  data: directorySyncWorkspaceSnapshotSchema,
  actions: [syncNowAction],
  refresh: ({ data }) => (data.activeRun ? 1_000 : undefined),
  view: ({ data }) => {
    type SyncViewBlock = OperatorViewBlock<typeof syncNowAction>;
    type SyncRegionBlock = OperatorRegionBlock<typeof syncNowAction>;
    const issueGroups = new Map<string, (typeof data.issues)[number][]>();
    for (const issue of data.issues) {
      const group = issueGroups.get(issue.kind);
      if (group) group.push(issue);
      else issueGroups.set(issue.kind, [issue]);
    }
    const activeBlocks: SyncRegionBlock[] = data.activeRun
      ? [activeProgress(data.activeRun)]
      : [];
    const changedFileBlocks: SyncRegionBlock[] = data.git
      ? [
          {
            type: "list",
            id: "changed-files",
            presentation: "activity",
            empty: "No changed files.",
            items: data.git.changedFiles.map((file, index) => ({
              id: `changed-${index + 1}`,
              title: file.path,
              description: changeLabel(file.status),
              metadata: [],
            })),
          },
        ]
      : [];
    const repository: SyncRegionBlock = {
      type: "key-values",
      id: "sync-repository-facts",
      items: [
        { label: "State", value: HEALTH_WORDS[data.health] },
        ...(data.git
          ? [
              { label: "Branch", value: data.git.branch },
              {
                label: "Remote",
                value: data.git.remoteLabel ?? "Local history only",
              },
              ...(data.git.lastCommit
                ? [{ label: "Last commit", value: data.git.lastCommit }]
                : []),
              ...(data.git.remoteLabel
                ? [
                    { label: "Commits ahead", value: data.git.ahead },
                    { label: "Commits behind", value: data.git.behind },
                  ]
                : []),
            ]
          : [{ label: "Remote", value: "files only" }]),
        { label: "Content files", value: data.directory.totalFiles },
        {
          label: "Types of entries",
          value: Object.keys(data.directory.byEntityType).length,
        },
        { label: "Issues", value: data.issues.length },
        { label: "Automatic sync", value: data.automation.autoSync },
        {
          label: "Watch interval",
          value: `${data.automation.watchIntervalMs} ms`,
        },
        {
          label: "Delete removed files",
          value: data.automation.deleteOnFileRemoval,
        },
        ...(data.automation.remoteIntervalMinutes === undefined
          ? []
          : [
              {
                label: "Remote interval",
                value: `${data.automation.remoteIntervalMinutes} min`,
              },
            ]),
        ...(data.automation.commitDebounceMs === undefined
          ? []
          : [
              {
                label: "Commit debounce",
                value: `${data.automation.commitDebounceMs} ms`,
              },
            ]),
      ],
    };
    const work: SyncRegionBlock[] = [
      ...activeBlocks,
      {
        type: "list",
        id: "recent-runs",
        presentation: "activity",
        empty: "No directory sync runs have completed yet.",
        items: data.recentRuns.map((run) => ({
          id: run.id,
          title: `${{ manual: "Manual sync", periodic: "Periodic sync", watcher: "Watch sync", save: "Save sync", startup: "Startup sync" }[run.source]} · ${run.outcome}`,
          description: run.summary,
          tone:
            run.outcome === "succeeded"
              ? "good"
              : run.outcome === "failed"
                ? "error"
                : "warn",
          metadata: [
            `Imported: ${run.imported}`,
            `Exported: ${run.exported}`,
            `Completed: ${run.completedAt}`,
          ],
        })),
      },
      ...changedFileBlocks,
    ];
    // Not reached, or reached and refused: the notice says which, in the
    // words sync status uses, and stands for a refusal's recorded issue.
    const refused = issueGroups.has("connection");
    const moving = data.git?.moving;
    const held = data.git?.notSyncing ?? moving;
    const notConnected: SyncRegionBlock[] = held
      ? [
          {
            type: "notice",
            id: "sync-not-syncing",
            title:
              held === moving
                ? "Moving to another repository"
                : NOT_SYNCING_TITLES[held.state],
            text: held.reason,
            tone:
              held.state === "attention" || held.state === "failed"
                ? "warn"
                : "neutral",
          },
        ]
      : data.git && !data.git.connected
        ? [
            {
              type: "notice",
              id: "sync-not-connected",
              title: refused
                ? "Repository connection refused"
                : "Repository not connected yet",
              text: notConnectedReason(refused),
              tone: "warn",
            },
          ]
        : [];
    // One visible exception per operation; every recorded diagnostic remains available.
    const blockers: SyncRegionBlock[] = [...issueGroups.entries()].flatMap(
      ([kind, issues]) => {
        if (kind === "connection" && notConnected.length > 0) return [];
        const ordered = [...issues].sort(
          (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
        );
        const latest = ordered[0];
        if (!latest) return [];
        const operation =
          kind === "git"
            ? "Repository sync"
            : kind === "export"
              ? "Content export"
              : kind === "import"
                ? "Content import"
                : kind === "placement"
                  ? "Content placement"
                  : kind === "source"
                    ? "Content folder"
                    : kind === "connection"
                      ? "Repository connection"
                      : kind === "quarantined"
                        ? "An unreadable file"
                        : kind;
        return [
          {
            type: "notice" as const,
            id: `sync-issues-${kind}`,
            title: `${operation} needs attention`,
            text:
              failingSyncText(data.failures ?? {}, kind) ??
              [
                `${ordered.length} recorded ${ordered.length === 1 ? "issue" : "issues"}`,
                latest.path,
              ]
                .filter(Boolean)
                .join(" · "),
            tone: "warn" as const,
            details: ordered.map((issue) =>
              [
                `Occurred: ${issue.occurredAt}`,
                issue.path ? `Path: ${issue.path}` : undefined,
                issue.message,
              ]
                .filter(Boolean)
                .join("\n"),
            ),
          },
        ];
      },
    );
    const blocks: SyncViewBlock[] = [
      ...notConnected,
      ...blockers,
      ...settingsNotice(data),
      ...leftOutNotice(data.git),
      {
        type: "columns",
        id: "sync-body",
        primary: work.map((block) =>
          block.type === "list"
            ? {
                type: "card" as const,
                id: `${block.id}-section`,
                label:
                  block.id === "recent-runs" ? "Recent runs" : "Changed files",
                metadata: [
                  block.id === "recent-runs"
                    ? `${block.items.length} retained`
                    : `${block.items.length} ${data.git?.changedFilesTruncated ? "shown" : "changed"}`,
                ],
                blocks: [
                  block,
                  ...(block.id === "changed-files" &&
                  data.git?.changedFilesTruncated
                    ? [
                        {
                          type: "notice" as const,
                          id: "changed-files-remainder",
                          text: `Showing the first ${block.items.length} changed files. The rest are not shown.`,
                        },
                      ]
                    : []),
                ],
              }
            : block,
        ),
        aside: [
          {
            type: "card",
            id: "sync-source-card",
            label: "Connection",
            blocks: [
              {
                type: "key-values",
                id: "sync-source",
                items: [
                  { label: "Folder", value: data.directory.displayPath },
                  { label: "Available", value: data.directory.exists },
                  {
                    label: "Watcher",
                    value: data.directory.watching ? "Watching" : "Stopped",
                  },
                  ...(data.directory.lastSettledAt
                    ? [
                        {
                          label: "Last settled",
                          value: data.directory.lastSettledAt,
                        },
                      ]
                    : []),
                ],
              },
            ],
          },
          {
            type: "card",
            id: "sync-repository-card",
            label: "Repository details",
            presentation: "disclosure",
            blocks: [repository],
          },
        ],
      },
    ];
    return {
      kicker: "Durability operations",
      title: "Sync",
      status: {
        label: HEALTH_WORDS[data.health],
        tone: HEALTH_TONES[data.health],
      },
      primaryAction: {
        action: syncNowAction,
        input: {},
        disabled: Boolean(data.activeRun),
      },
      blocks,
    };
  },
});

/**
 * What a load of the page finds wrong by itself. It is shown while it lasts
 * and never recorded, so the record holds only what syncs did.
 */
function foundIssue(
  kind: FailingSyncKind,
  message: string,
): DirectorySyncIssue {
  return {
    id: `found:${kind}`,
    kind,
    message: sanitizeMessage(message),
    occurredAt: new Date().toISOString(),
  };
}

export interface DirectorySyncWorkspaceProviderOptions {
  context: DirectorySyncCore & {
    readonly runtime: Pick<DirectorySyncContext["runtime"], "studio">;
  };
  config: DirectorySyncConfig;
  getDirectorySync: () => IDirectorySync;
  getGitSync: () => IGitSync | undefined;
  operationStatus: DirectorySyncOperationStatusService;
  /** Minutes between checks of the remote, when Studio can set them. */
  syncInterval?: (() => number) | undefined;
}

/** Optional Studio provider. directory-sync owns data and actions; Studio owns rendering. */
export class DirectorySyncWorkspaceProvider {
  private readonly options: DirectorySyncWorkspaceProviderOptions;

  constructor(options: DirectorySyncWorkspaceProviderOptions) {
    this.options = options;
  }

  async getSnapshot(): Promise<DirectorySyncWorkspaceSnapshot> {
    const directory = await this.options.getDirectorySync().getStatus();
    this.options.operationStatus.setSyncPath(directory.syncPath);
    const found: DirectorySyncIssue[] = directory.exists
      ? []
      : [foundIssue("source", "The configured sync directory is unavailable")];
    let gitStatus: GitSyncStatus | undefined;
    const gitSync = this.options.getGitSync();
    if (gitSync) {
      try {
        gitStatus = await gitSync.getStatus();
      } catch (error) {
        found.push(
          foundIssue("git", getErrorMessage(error, "Git status unavailable")),
        );
      }
    }
    // A clean checkout does not tell that its repository is reached: a failed
    // sync stands until one works.
    const operations = await this.options.operationStatus.getSnapshot();
    const issues = [...found, ...operations.issues];
    const lastSettledAt =
      operations.recentRuns[0]?.completedAt ??
      directory.lastSync?.toISOString();
    return directorySyncWorkspaceSnapshotSchema.parse({
      health: operations.activeRun
        ? "active"
        : gitStatus && !gitStatus.connected
          ? "not-connected"
          : gitStatus?.notSyncing?.state === "paused"
            ? "paused"
            : issues.length > 0 || gitStatus?.notSyncing
              ? "attention"
              : "healthy",
      directory: {
        displayPath: basename(directory.syncPath) || "brain-data",
        exists: directory.exists,
        watching: directory.watching,
        totalFiles: directory.stats.totalFiles,
        byEntityType: directory.stats.byEntityType,
        ...(lastSettledAt ? { lastSettledAt } : {}),
      },
      git: gitStatus ? await this.toSafeGitStatus(gitStatus) : null,
      automation: {
        autoSync: this.options.config.autoSync,
        watchIntervalMs: this.options.config.watchInterval,
        ...(gitSync?.hasRemote()
          ? {
              remoteIntervalMinutes:
                this.options.syncInterval?.() ??
                this.options.config.syncInterval,
            }
          : {}),
        ...(gitSync
          ? {
              commitDebounceMs: this.options.config.commitDebounce,
            }
          : {}),
        deleteOnFileRemoval: this.options.config.deleteOnFileRemoval,
      },
      ...(operations.activeRun ? { activeRun: operations.activeRun } : {}),
      recentRuns: operations.recentRuns,
      issues,
      failures: operations.failures,
    });
  }

  async registerStudioWorkspace(): Promise<string | undefined> {
    const { studio } = this.options.context.runtime;
    if (!studio.isAvailable()) return undefined;
    const registration = studio.source({
      definition: directorySyncWorkspace,
      bind: (context) =>
        directorySyncWorkspace.bind(context, {
          load: () => this.getSnapshot(),
          actions: [
            syncNowAction.bind(context, ({ caller, input }) =>
              runSync(
                {
                  context: this.options.context,
                  directorySync: this.options.getDirectorySync(),
                  pluginId: this.options.context.pluginId,
                  gitSync: this.options.getGitSync(),
                  operationStatus: this.options.operationStatus,
                },
                caller,
                input,
                "studio",
              ),
            ),
          ],
        }),
    });
    return studio.register(registration);
  }

  async unregisterStudioWorkspace(): Promise<void> {
    await this.options.context.runtime.studio.unregister(
      `${this.options.context.pluginId}:sync`,
    );
  }

  private async toSafeGitStatus(
    status: GitSyncStatus,
  ): Promise<NonNullable<DirectorySyncWorkspaceSnapshot["git"]>> {
    const changedFiles = status.files.slice(0, 20).map((file) => ({
      path: normalizeGitPath(file.path),
      status: file.status.trim() || "changed",
    }));
    // One connected in Studio takes the place of the one in brain.yaml.
    const configured =
      status.remote === undefined ||
      splitGitRemoteCredential(status.remote).remoteUrl ===
        configuredRemote(this.options.config);
    const remoteLabel =
      (configured ? safeRemoteLabel(this.options.config) : undefined) ??
      ownerLabel(status.remote);
    return {
      branch: status.branch,
      ...(remoteLabel ? { remoteLabel } : {}),
      connected: status.connected,
      ...(status.notSyncing ? { notSyncing: status.notSyncing } : {}),
      ...(status.moving ? { moving: status.moving } : {}),
      hasChanges: status.hasChanges,
      ahead: status.ahead,
      behind: status.behind,
      ...(status.lastCommit ? { lastCommit: status.lastCommit } : {}),
      changedFiles,
      changedFilesTruncated: status.files.length > changedFiles.length,
      leftOut: await leftOutFiles(this.options.getDirectorySync(), status),
      settingsNotUsed: status.settingsNotUsed ?? [],
    };
  }
}

function normalizeGitPath(path: string): string {
  const normalized = path.replaceAll("\\", "/").replace(/^\.\//, "");
  if (normalized.startsWith("../") || normalized.startsWith("/")) {
    return "content file";
  }
  return normalized.slice(0, 300) || "content file";
}

/** The owner/name of a repository connected in Studio. */
function ownerLabel(remote: string | undefined): string | undefined {
  return /([^/]+\/[^/]+?)\.git$/.exec(remote ?? "")?.[1];
}

/** The address of the repository in brain.yaml, as Git status gives it. */
function configuredRemote({ git }: DirectorySyncConfig): string | undefined {
  if (!git?.repo && !git?.gitUrl) return undefined;
  const { repo, gitUrl } = git;
  return splitGitRemoteCredential(gitUrl ?? `https://github.com/${repo}.git`)
    .remoteUrl;
}

function safeRemoteLabel(config: DirectorySyncConfig): string | undefined {
  if (config.git?.repo) return config.git.repo;
  const value = config.git?.gitUrl;
  if (!value) return undefined;
  if (value.startsWith("file:")) return "local remote";
  try {
    const url = new URL(value);
    const path = url.pathname.replace(/^\//, "").replace(/\.git$/, "");
    return path ? `${url.hostname}/${path}` : url.hostname;
  } catch {
    const scp = /^(?:[^@]+@)?([^:]+):(.+?)(?:\.git)?$/.exec(value);
    if (!scp?.[1] || !scp[2]) return "configured remote";
    return `${scp[1]}/${scp[2].replace(/\.git$/, "")}`;
  }
}
