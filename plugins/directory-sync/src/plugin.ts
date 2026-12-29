import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  serviceRuntime,
  withJobHandlers,
  withStartupImport,
  withWebRoutes,
} from "@brains/sdk/internal/service-runtime";
import { directorySyncConfigSchema } from "./types";
import { directorySyncContextOf } from "./lib/sync-context";
import { DirectorySyncService } from "./service";
import { ownerGit } from "./lib/owner-git";
import type { GitHubHost } from "./lib/github-repository";
import {
  historyRead,
  readHistory,
  readStatus,
  runSync,
  statusRead,
  syncAction,
} from "./lib/sync-operations";

/** Where the agent syncs and asks how sync stands: the package's own tools. */
const SYNC_INSTRUCTIONS =
  "Content sync runs through directory-sync_act's sync, only when the user asks to sync, refresh, pull, import or back up the content; directory-sync_status answers every sync status follow-up; directory-sync_history reads an entry's git history. A file attached in chat is not in the content directory: save it with system_create with source kind upload, and do not sync for it.";

/** What the package holds once set up: directory sync as it runs. */
export interface DirectorySyncState {
  readonly sync: DirectorySyncService;
  readonly routes: WebRouteDefinition[];
}

export interface DirectorySyncDeps {
  /** Another place for GitHub, for a test. */
  readonly github?: GitHubHost | undefined;
  /** A test's view of the package's state once set up. */
  readonly onSetup?: ((state: DirectorySyncState) => void) | undefined;
}

/**
 * Directory sync: the brain's records mirrored to Markdown files and, with
 * Git configured, to the checkout the git broker owns; the startup import,
 * durable export, the file watcher, its sync tools, its Studio workspace and
 * its answers about the sync directory. Registered as its class did: the
 * common work first, its jobs, then Git and each role's work.
 */
export function createDirectorySyncPackage(
  deps: DirectorySyncDeps = {},
): ServicePackageDefinition<typeof directorySyncConfigSchema> {
  const service = defineServicePlugin<
    typeof directorySyncConfigSchema,
    DirectorySyncState
  >(
    {
      id: "directory-sync",
      config: directorySyncConfigSchema,
      setup: async (context): Promise<DirectorySyncState> => {
        const runtime = serviceRuntime(context);
        const sync = new DirectorySyncService(
          context.config,
          directorySyncContextOf(runtime),
        );
        // Changing a connection, and following it, is the serving role's.
        const owner = runtime.executionOnly
          ? undefined
          : ownerGit(runtime, context.config, sync, deps.github);
        await sync.registerCommon();
        // After its job handlers: a replay Git runs here queues them.
        runtime.registering(() => sync.registerRoles());
        // Once every type is registered: a brain that cannot keep a losing
        // edit must not sync files at all.
        runtime.registered(() => sync.assertConflictsCanBeKept());
        runtime.ready(async () => {
          await sync.ready();
          await owner?.start().catch(() => {
            // The broker finds the same, keeps local history and says why.
            runtime.logger.warn("The saved GitHub connection can't be read");
          });
        });
        context.lifecycle.onCleanup(async () => {
          await sync.shutdown();
          await owner?.stop();
        });
        const state = { sync, routes: owner?.routes() ?? [] };
        deps.onSetup?.(state);
        return state;
      },
    },
    {
      instructions: () => SYNC_INSTRUCTIONS,
      // The agent's sync: its status and history to read, and the sync to run.
      operations: (context) => {
        const sync = context.state.sync;
        const operationsDeps = sync.operationsDeps();
        return [
          statusRead.bind(context, () => readStatus(operationsDeps)),
          // History reads git; a brain without it has none to read.
          ...(sync.hasGitSync()
            ? [
                historyRead.bind(context, ({ input }) =>
                  readHistory(operationsDeps, input),
                ),
              ]
            : []),
          syncAction.bind(context, ({ caller, input }) =>
            runSync(operationsDeps, caller, input, "agent"),
          ),
        ];
      },
    },
  );
  return withJobHandlers<typeof directorySyncConfigSchema, DirectorySyncState>(
    // With initial sync it brings the brain's content in at startup: the
    // shell writes no default until that import succeeds, and none when
    // the service cannot start.
    withStartupImport(
      withWebRoutes<typeof directorySyncConfigSchema, DirectorySyncState>(
        service,
        ({ state }) => state.routes,
      ),
      ({ config }) => config.initialSync,
    ),
    ({ state }) => state.sync.jobHandlers(),
  );
}
